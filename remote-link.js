// Phiên điều khiển chỉ truyền trạng thái và lệnh, không truyền hồ sơ hay kết quả.
const remoteKey = () => Array.from(crypto.getRandomValues(new Uint8Array(12)),
  n => n.toString(16).padStart(2,'0')).join('');
let realtimeClient;
const tetEndpoint = 'https://pohtstgorrnwcjkkoxxw.supabase.co';
const tetPublicKey = 'sb_publishable_dGhT8lm_nKQXpnTLCVVLVw_e-LoeW-0';
function openRemoteChannel(key, receive, connection) {
  realtimeClient ??= supabase.createClient(tetEndpoint,
    tetPublicKey, {auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const channel = realtimeClient.channel('tet-control-'+key);
  let online = false, closed = false;
  const link = {
    send(payload) {
      if (online && !closed) channel.send({type:'broadcast',event:'remote',payload}).catch(()=>{});
    },
    close() {
      closed = true;
      realtimeClient.removeChannel(channel).catch(()=>{});
    }
  };
  channel.on('broadcast',{event:'remote'},({payload})=>{
    if (!closed && payload && typeof payload==='object') receive(payload);
  }).subscribe(status=>{
    if (closed) return;
    online = status==='SUBSCRIBED';
    connection(online);
  });
  return link;
}
