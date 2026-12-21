// Sync is opt-in. The server stores a snapshot and accepts only the expected revision.
const cloud=(()=>{
 const id=x=>document.getElementById(x), configKey=key+'-config', metaKey=key+'-sync'
 const read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}}
 let config=read(configKey)
 let client, owner, busy=false, timer, paused=false, last, stored=localStorage.getItem(key)
 const status=(label,msg='')=>{id('syncBtn').textContent=label;id('syncMsg').textContent=msg||label}
 function show(){id('syncDialog').showModal();if(owner)run()}
 function saveLocal(){
  const value=JSON.stringify(s)
  try{
   if(localStorage.getItem(key)!==stored){
    paused=true;status('本机有更新','另一标签页已写入，请导出本页记录后刷新。');return
   }
   if(value===stored)return
   localStorage.setItem(key,value);stored=value
   if(owner&&!paused){status('待同步');clearTimeout(timer);timer=setTimeout(run,1000)}
  }catch{paused=true;warn();status('保存失败')}
 }
 id('pairFile').onchange=async function(){
  if(!this.files[0])return
  try{
   if(this.files[0].size>2048)throw Error()
   const x=JSON.parse(await this.files[0].text())
   if(x.type!=='daily180-link'||typeof x.ref!=='string'||typeof x.pub!=='string'||!/^[a-z0-9]{20}$/.test(x.ref)||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(x.pub))throw Error()
   if(config&&(x.ref!==config.ref||x.pub!==config.pub)){
    id('pairHint').textContent='已配置其他项目。请核对来源后再手动切换。';return
   }
   id('pwd').value=''
   id('ref').value=x.ref;id('pub').value=x.pub
   id('setup').open=false
   id('pairHint').textContent='已填入项目 '+x.ref+'。请核对编号后登录。'
  }catch{id('pairHint').textContent='请选择 Daily180-connect.json，学习备份请从首页导入。'}
  finally{this.value=''}
 }
 function init(){
  if(!config)return
  id('ref').value=config.ref;id('pub').value=config.pub
  const url='https://'+config.ref+'.supabase.co'
  client=new DailyAuth({url:url+'/auth/v1',headers:{apikey:config.pub},storageKey:key+'-session-'+config.ref,detectSessionInUrl:false,persistSession:true,autoRefreshToken:true})
  client.onAuthStateChange((event,session)=>{
   if(session&&owner!==session.user.id){
    owner=session.user.id
    id('loginBox').hidden=true;id('actions').hidden=false
    id('account').textContent=session.user.email
    status('检查云端…');setTimeout(run,0)
   }else if(event==='SIGNED_OUT'){
    owner=null;id('loginBox').hidden=false;id('actions').hidden=true;status('仅本机')
   }
  })
 }
 async function login(e){
  e.preventDefault()
  const ref=id('ref').value.trim(),pub=id('pub').value.trim()
  if(!/^[a-z0-9]{20}$/.test(ref)||!/^sb_publishable_[a-zA-Z0-9_-]+$/.test(pub)){
    id('setup').open=true;status('仅本机','请输入项目 ID 和 sb_publishable_ 开头的公开密钥。');return
  }
  if(!config||config.ref!==ref||config.pub!==pub){
    localStorage.setItem(configKey,JSON.stringify({ref,pub}))
    if(client){localStorage.removeItem(key+'-session-'+config.ref);location.reload();return}
    config={ref,pub}
    init()
  }
  const password=id('pwd').value;id('pwd').value=''
  status('登录中…')
  try{const {error}=await client.signInWithPassword({email:id('mail').value.trim(),password});if(error)throw error}
  catch{status('仅本机','登录失败，请检查网络、项目和工作台账户。')}
 }
 async function call(path,body){
  const {data:{session}}=await client.getSession()
  if(!session||session.user.id!==owner)throw Error('请重新登录。')
  const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),12000)
  try{
   const r=await fetch('https://'+config.ref+'.supabase.co/rest/v1/'+path,{method:body?'POST':'GET',cache:'no-store',headers:{apikey:config.pub,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:ctrl.signal})
   if(!r.ok)throw Error('同步服务返回 '+r.status+'，请检查账户和数据库配置。')
   return await r.json()
  }finally{clearTimeout(timeout)}
 }
 const scope=()=>config.ref+'/'+owner
 function setBase(rev,value){
  localStorage.setItem(metaKey,JSON.stringify({scope:scope(),rev,value}))
  if(stored!==value){status('待同步');setTimeout(run,800)}
  else status('已同步','已同步 · 版本 '+rev+' · '+new Date().toLocaleTimeString())
 }
 function replace(state){
  if(localStorage.getItem(key)!==stored)throw Error('本机另一个标签页有更新，请刷新。')
  localStorage.setItem(key+'-previous',stored)
  localStorage.setItem(key,JSON.stringify(state));stored=JSON.stringify(state)
  s=state;chosen=[];revealed=false;render()
 }
 function resolve(remote){
  paused=true;last=remote
  const other=remote.state
  id('compare').textContent='本机第 '+s.day+' 天，'+s.extra.length+' 张卡。'+(other?'云端第 '+other.day+' 天，'+other.extra.length+' 张卡，更新于 '+new Date(remote.updated_at).toLocaleString()+'。':'云端尚无记录。')
  id('pull').hidden=!other;id('remoteBackup').hidden=!other;id('choice').hidden=false
  status('选择同步记录','请先导出需要保留的记录，再选择一份作为同步起点。两份记录不会自动合并。')
 }
 async function run(action=''){
  if(!owner||busy||paused&&!action)return
  if(action==='refresh'&&!paused)action=''
  if(!navigator.onLine){status('离线 · 待同步');return}
  if(!action&&document.activeElement.matches('input,textarea')&&read(metaKey)?.value===stored)return
  if(localStorage.getItem(key)!==stored){status('本机有更新','请先导出本页记录，再刷新。');return}
  const original=stored,user=owner
  busy=true
  try{
   const meta=read(metaKey),base=meta?.scope===scope()?meta:null
   const upload=action==='upload'||(!action&&base&&base.value!==stored)
   if(upload){
    const expected=action?last.rev:base.rev
    if(action&&last.state)localStorage.setItem(key+'-previous',last.payload)
    const rev=await call('rpc/daily180_save',{expected,content:original})
    if(user!==owner)return
    if(rev===expected+1){
     paused=false;id('choice').hidden=true;setBase(rev,original);return
    }
   }
   const rows=await call('daily180_progress?select=rev,payload,updated_at')
   if(user!==owner)return
   const remote=rows[0]||{rev:0}
   if(remote.rev){remote.state=parseRecord(remote.payload);if(remote.state.version!==2)throw Error('请更新工作台')}
   if(original!==stored||localStorage.getItem(key)!==stored||document.activeElement.matches('input,textarea')){status('待同步');return}
   if(remote.payload===stored&&base){paused=false;id('choice').hidden=true;setBase(remote.rev,stored);return}
   if(remote.state&&((action==='download'&&last.rev===remote.rev)||(!action&&base&&remote.rev>base.rev&&base.value===stored))){
    replace(remote.state);paused=false;id('choice').hidden=true;setBase(remote.rev,stored);return
   }
   resolve(remote)
  }catch(e){status('未同步',e.message+' 本机记录保留，请稍后重试。')}
  finally{busy=false}
 }
 async function choose(which){
  if(!last||busy)return
  const msg=which==='upload'?'将本机的全部学习记录（包括笔记、测评和词卡）上传至你的 Supabase 账户，替换云端版本并开启自动同步？':'用云端记录替换本机数据并开启自动同步？'
  if(confirm(msg))await run(which)
 }
 async function logout(){
  if(busy||!confirm('断开同步并退出登录？这台设备仍会保留本地学习记录。'))return
  paused=true;owner=null;clearTimeout(timer)
  try{await client.signOut({scope:'local'})}finally{localStorage.removeItem(key+'-session-'+config.ref);localStorage.removeItem(metaKey);location.reload()}
 }
 window.addEventListener('online',()=>run())
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()})
 window.addEventListener('focus',()=>run())
 setInterval(()=>{if(!document.hidden)run()},30000)
 return {init,run,show,saveLocal,login,choose,logout,remoteBackup:()=>download('云端记录.json',last.payload),previous:()=>{const old=localStorage.getItem(key+'-previous');if(old)download('替换前记录.json',old);else alert('没有可恢复的副本。')}}
})()
