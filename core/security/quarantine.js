const fs=require("node:fs");
const path=require("node:path");
const {PermissionFlagsBits}=require("discord.js");
const {N}=require("../identity/registry");

const snapshotFile=path.join(process.cwd(),"data","join-quarantine.json");
function loadSnapshots(){try{return new Map(Object.entries(JSON.parse(fs.readFileSync(snapshotFile,"utf8"))).filter(([,ids])=>Array.isArray(ids)));}catch{return new Map();}}
const roleSnapshots=loadSnapshots();
function persistSnapshots(){fs.mkdirSync(path.dirname(snapshotFile),{recursive:true});const tmp=snapshotFile+`.${process.pid}.tmp`;fs.writeFileSync(tmp,JSON.stringify(Object.fromEntries(roleSnapshots),null,2),{mode:0o600});fs.renameSync(tmp,snapshotFile);}

async function ensureRole(guild){
  let role=guild.roles.cache.find(r=>r.name===N.roles.quarantine);
  if(!role){
    role=await guild.roles.create({
      name:N.roles.quarantine,
      permissions:[],
      reason:"Security Bot immediate join quarantine"
    });
  }
  return role;
}

async function lockChannels(guild,role){
  const channels=[...guild.channels.cache.values()]
    .filter(channel=>channel.isTextBased?.()||channel.isVoiceBased?.());

  await Promise.allSettled(channels.map(channel =>
    channel.permissionOverwrites.edit(role.id,{
      [PermissionFlagsBits.ViewChannel]:false,
      [PermissionFlagsBits.SendMessages]:false,
      [PermissionFlagsBits.Connect]:false,
      [PermissionFlagsBits.Speak]:false
    })
  ));
}

async function quarantine(member,reason="Immediate join quarantine"){
  if(!member?.guild||member.user?.bot)return null;

  const role=await ensureRole(member.guild);
  const removableRoles=member.roles.cache.filter(currentRole =>
    currentRole.id!==member.guild.id &&
    currentRole.id!==role.id &&
    currentRole.editable
  );

  roleSnapshots.set(`${member.guild.id}:${member.id}`,[...removableRoles.keys()]);
  persistSnapshots();

  if(removableRoles.size) await member.roles.remove(removableRoles,reason);
  await member.roles.add(role,reason);
  await lockChannels(member.guild,role);

  return {
    guildId:member.guild.id,
    memberId:member.id,
    roleId:role.id,
    previousRoleIds:[...removableRoles.keys()],
    reason,
    time:Date.now()
  };
}

async function release(member){
  if(!member?.guild)return false;

  const role=member.guild.roles.cache.find(r=>r.name===N.roles.quarantine);
  if(!role)return false;

  const key=`${member.guild.id}:${member.id}`;
  const previousRoleIds=roleSnapshots.get(key)||[];
  const restorable=previousRoleIds
    .map(id=>member.guild.roles.cache.get(id))
    .filter(r=>r?.editable&&r.id!==role.id&&r.id!==member.guild.id);

  if(restorable.length) await member.roles.add(restorable,"Security Bot verification passed");
  if(member.roles.cache.has(role.id)) await member.roles.remove(role,"Security Bot verification passed");

  roleSnapshots.delete(key);
  persistSnapshots();
  return true;
}

module.exports={ensureRole,quarantine,release};