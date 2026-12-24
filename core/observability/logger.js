const {EmbedBuilder}=require("discord.js");const {N}=require("../identity/registry");
const {formatForLog}=require("./forensics");
const {getGuildConfig}=require("../config/store");const {recordLiveEvent}=require("./dashboard");
function incidentEmbed(i){const sev=i.severity||N.labels.medium;return new EmbedBuilder().setTitle(`${N.product.name} • ${i.title||"Security event"}`).setDescription(i.description||"Security telemetry recorded.").addFields({name:"Type",value:i.type||N.labels.system,inline:true},{name:"Severity",value:sev,inline:true},{name:"Attacker / Actor",value:i.actor?`<@${i.actor}>\nID: ${i.actor}`:"System",inline:true},{name:"Action",value:i.action||"Not specified",inline:true},...(i.targetId?[{name:"Target ID",value:String(i.targetId),inline:true}]:[]),...(i.evidence?[{name:"Evidence",value:String(i.evidence).slice(0,1000)}]:[]),...(i.forensicFields||[])).setTimestamp();}
async function sendLog(guild,incident){
  incident.forensicFields=incident.forensicFields||formatForLog(guild,incident,incident.action||"automatic security response");
  recordLiveEvent(guild,(incident.title||"Security event")+" • "+(incident.severity||N.labels.medium));
  const channelId=getGuildConfig(guild.id).security?.logChannelId;
  if(!channelId)return false;
  const channel=guild.channels.cache.get(channelId)||await guild.channels.fetch(channelId).catch(()=>null);
  if(!channel?.isTextBased?.()||typeof channel.send!=="function")return false;
  await channel.send({embeds:[incidentEmbed(incident)]});
  return true;
}
module.exports={incidentEmbed,sendLog};