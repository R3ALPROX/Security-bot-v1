const {ChannelType,EmbedBuilder}=require("discord.js");
const {N}=require("../identity/registry");
const {getGuildConfig,updateGuildConfig}=require("../config/store");
const {getMonitoringState}=require("./monitor");

const states=new Map();
const COLORS={safe:0x64748b,watch:0xd6a84f,high:0xe58a42,critical:0xd94b55};
function getState(guild){
  if(!states.has(guild.id))states.set(guild.id,{startedAt:Date.now(),incidents:0,blocked:0,snapshots:0,threat:"LOW",events:[],latestSnapshot:null,latestIncident:null});
  return states.get(guild.id);
}
function uptime(ms){
  const n=Math.floor(Math.max(0,ms)/1000),d=Math.floor(n/86400),h=Math.floor(n%86400/3600),m=Math.floor(n%3600/60);
  return d?d+"d "+h+"h":h?h+"h "+m+"m":m+"m";
}
function statusFor(m){
  if(!m.lastCheck||Date.now()-m.lastCheck>90000)return "CHECKING";
  return m.status==="HEALTHY"?"OPERATIONAL":"DEGRADED";
}
function buildEmbed(guild){
  const s=getState(guild),m=getMonitoringState(guild),status=statusFor(m);
  const color=s.threat==="CRITICAL"?COLORS.critical:s.threat==="HIGH"?COLORS.high:s.threat==="ELEVATED"?COLORS.watch:COLORS.safe;
  const feed=s.events.slice(-4).reverse().map(e=>"• "+e.text+" · "+e.time).join("\n")||"No recent security events.";
  const incident=s.latestIncident? s.latestIncident.title+" · "+s.latestIncident.severity:"No incidents recorded.";
  const baseline=s.latestSnapshot?new Date(s.latestSnapshot.time).toISOString().replace("T"," ").slice(0,19)+" UTC":"Waiting for baseline";
  return new EmbedBuilder()
    .setColor(color)
    .setAuthor({name:"VORHEX  /  SECURITY"})
    .setDescription("**"+status+"**  ·  "+s.threat+" THREAT\n"+(status==="OPERATIONAL"?"Monitoring and protection services are running.":"Monitoring health is being checked or needs attention."))
    .addFields(
      {name:"SECURITY",value:"Incidents  **"+s.incidents+"**\nContained  **"+s.blocked+"**",inline:true},
      {name:"SERVER",value:"Members  **"+m.members+"**\nBots checked  **"+m.bots+"**",inline:true},
      {name:"SYSTEM",value:"Latency  **"+(Number.isFinite(m.latency)?m.latency+" ms":"—")+"**\nUptime  **"+uptime(Date.now()-s.startedAt)+"**",inline:true},
      {name:"LIVE ACTIVITY",value:feed.slice(0,1024),inline:false},
      {name:"LATEST INCIDENT",value:incident.slice(0,1024),inline:false},
      {name:"RECOVERY BASELINE",value:baseline+"\nSnapshots recorded  **"+s.snapshots+"**",inline:false}
    )
    .setFooter({text:"VORHEX  •  Automated security telemetry  •  Refreshes every 15 seconds"})
    .setTimestamp();
}
async function refresh(guild){
  const cfg=getGuildConfig(guild.id);
  if(!cfg.dashboard?.messageId||!cfg.dashboard?.channelId)return false;
  const ch=guild.channels.cache.get(cfg.dashboard.channelId)||await guild.channels.fetch(cfg.dashboard.channelId).catch(()=>null);
  if(!ch?.isTextBased())return false;
  const msg=await ch.messages.fetch(cfg.dashboard.messageId).catch(()=>null);
  if(!msg)return false;
  await msg.edit({content:null,embeds:[buildEmbed(guild)]}).catch(()=>{});
  return true;
}
async function ensureDashboard(guild){
  const cfg=getGuildConfig(guild.id);
  let ch=cfg.dashboard?.channelId?guild.channels.cache.get(cfg.dashboard.channelId):null;
  if(!ch)ch=guild.channels.cache.find(c=>c.name==="vorhex-dashboard"&&c.type===ChannelType.GuildText);
  if(!ch)ch=await guild.channels.create({name:"vorhex-dashboard",type:ChannelType.GuildText,reason:"VORHEX live security dashboard"});
  const s=getState(guild);
  let msg=cfg.dashboard?.messageId?await ch.messages.fetch(cfg.dashboard.messageId).catch(()=>null):null;
  if(!msg)msg=await ch.send({embeds:[buildEmbed(guild)]});
  updateGuildConfig(guild.id,{dashboard:{channelId:ch.id,messageId:msg.id}});
  await refresh(guild);
  return {channel:ch,message:msg};
}
function started(guild,snapshotCount=1){
  const s=getState(guild);s.startedAt=s.startedAt||Date.now();s.snapshots=Math.max(s.snapshots,snapshotCount);s.threat="LOW";
}
function recordIncident(guild,severity,incident={}){
  const s=getState(guild);s.incidents++;
  if(severity===N.labels.critical)s.threat="CRITICAL";
  else if(severity===N.labels.high&&s.threat!=="CRITICAL")s.threat="HIGH";
  else if(severity===N.labels.medium&&s.threat==="LOW")s.threat="ELEVATED";
  s.latestIncident={title:incident.title||"Security event",severity,time:Date.now()};
  s.events.push({time:new Date().toLocaleTimeString(),text:(incident.title||"Security event")+" · "+severity});
  if(s.events.length>20)s.events.shift();void refresh(guild);
}
function recordLiveEvent(guild,text){
  const s=getState(guild);s.events.push({time:new Date().toLocaleTimeString(),text:String(text).slice(0,120)});
  if(s.events.length>20)s.events.shift();void refresh(guild);
}
function recordBlocked(guild){
  const s=getState(guild);s.blocked++;if(s.threat==="LOW")s.threat="ELEVATED";void refresh(guild);
}
function recordSnapshot(guild,snapshot){
  const s=getState(guild);s.snapshots++;s.latestSnapshot={time:snapshot?.time||Date.now()};recordLiveEvent(guild,"Recovery snapshot captured");
}
function recoverThreat(guild){
  const s=getState(guild);s.threat="LOW";void refresh(guild);
}
function startLiveTicker(client){
  setInterval(()=>{for(const guild of client.guilds.cache.values()){
    const cfg=getGuildConfig(guild.id);if(cfg.security?.initialized&&cfg.security?.enabled)void refresh(guild);
  }},15000).unref();
}
module.exports={ensureDashboard,started,recordIncident,recordLiveEvent,recordBlocked,recordSnapshot,recoverThreat,startLiveTicker};
