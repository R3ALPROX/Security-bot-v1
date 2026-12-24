const {ActionRowBuilder,ButtonBuilder,ButtonStyle}=require("discord.js");
const {quarantine,release}=require("./quarantine");
const {inspect,getProfile}=require("./verification");
const {getGuildConfig}=require("../config/store");

const HUMAN_VERIFY_PREFIX="security:verify-human:";

async function handleJoin(member){
  const cfg=getGuildConfig(member.guild.id);
  if(!cfg.security?.initialized||!cfg.security?.enabled)return null;
  try{
    const quarantineResult=await quarantine(member);
    if(!quarantineResult)return null;

    const profile=await inspect(member);

    if(profile.isBot){
      if(profile.verifiedBot){
        await release(member);
        return {...profile,decision:"ALLOW",released:true};
      }
      return {...profile,released:false};
    }

    const row=new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId(HUMAN_VERIFY_PREFIX+member.guild.id)
        .setLabel("Verify")
        .setStyle(ButtonStyle.Success)
    );

    await member.send({
      content:"Security Bot has temporarily quarantined your account while it verifies this server join. Press Verify to confirm that you are a human account.",
      components:[row]
    }).catch(()=>{});

    return {...profile,released:false};
  }catch(error){
    console.error("[Security Bot] Failed to verify new member:",error);
    return null;
  }
}

async function handleHumanVerification(interaction){
  if(!interaction.customId?.startsWith(HUMAN_VERIFY_PREFIX))return false;

  const guildId=interaction.customId.slice(HUMAN_VERIFY_PREFIX.length);
  const guild=await interaction.client.guilds.fetch(guildId).catch(()=>null);
  const member=await guild?.members.fetch(interaction.user.id).catch(()=>null);
  if(!member){await interaction.reply({content:"This verification session is no longer available. Please contact a server moderator.",ephemeral:true}).catch(()=>{});return true;}

  const profile=getProfile(member.guild.id,member.id);
  if(!profile||profile.isBot){
    await interaction.reply({content:"Verification state is invalid. Security Bot will keep this account quarantined for review.",ephemeral:true}).catch(()=>{});
    return true;
  }

  const released=await release(member);
  await interaction.reply({
    content:released
      ?"Human verification completed. Your previous roles have been restored."
      :"Security Bot could not restore the previous roles. The account remains protected.",
    ephemeral:true
  }).catch(()=>{});

  return true;
}

module.exports={handleJoin,handleHumanVerification};