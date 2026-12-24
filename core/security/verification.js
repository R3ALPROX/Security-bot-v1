const fs=require("node:fs");
const path=require("node:path");
const profileFile=path.join(process.cwd(),"data","join-verification.json");
function loadProfiles(){try{return new Map(Object.entries(JSON.parse(fs.readFileSync(profileFile,"utf8"))));}catch{return new Map();}}
const profiles=loadProfiles();
function persistProfiles(){fs.mkdirSync(path.dirname(profileFile),{recursive:true});const tmp=profileFile+`.${process.pid}.tmp`;fs.writeFileSync(tmp,JSON.stringify(Object.fromEntries(profiles),null,2),{mode:0o600});fs.renameSync(tmp,profileFile);}

async function inspect(member){
  const user=await member.user.fetch(true).catch(()=>member.user);
  const flags=user.flags;
  const profile={
    guildId:member.guild.id,
    memberId:member.id,
    username:user.tag||user.username,
    accountId:user.id,
    isBot:Boolean(user.bot),
    accountCreatedAt:user.createdAt?.toISOString?.()||null,
    accountAgeDays:user.createdAt?Math.floor((Date.now()-user.createdAt.getTime())/86400000):null,
    publicFlags:flags?.toArray?.()||[],
    verifiedBot:Boolean(user.bot&&flags?.toArray?.().includes("VerifiedBot")),
    verifiedBotDeveloper:Boolean(user.bot&&flags?.has?.("VerifiedDeveloper")),
    profileFetched:true,
    inspectedAt:Date.now()
  };

  if(user.bot){
    profile.applicationSignals={
      botAccount:true,
      discordVerifiedBot:profile.verifiedBot,
      verifiedDeveloper:profile.verifiedBotDeveloper,
      applicationDashboardAccessible:"not available for arbitrary third-party applications",
      commandInspection:"not available without the target application's authorization context"
    };
    profile.decision=profile.verifiedBot?"ALLOW":"REVIEW";
  }else{
    profile.humanSignals={
      botAccount:false,
      accountAgeDays:profile.accountAgeDays,
      publicFlags:profile.publicFlags
    };
    profile.decision="HUMAN_VERIFICATION_REQUIRED";
  }

  profiles.set(`${member.guild.id}:${member.id}`,profile);
  persistProfiles();
  return profile;
}

function getProfile(guildId,memberId){
  return profiles.get(`${guildId}:${memberId}`)||null;
}

function remove(guildId,memberId){
  profiles.delete(`${guildId}:${memberId}`);
  persistProfiles();
}

module.exports={inspect,getProfile,remove};