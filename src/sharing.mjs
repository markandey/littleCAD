export function shareLinks(url,message){
  const targets=[
    ['Facebook','https://www.facebook.com/sharer/sharer.php',{u:url}],
    ['X (Twitter)','https://twitter.com/intent/tweet',{text:message,url}],
    ['Reddit','https://www.reddit.com/submit',{url,title:message}],
    ['WhatsApp','https://wa.me/',{text:[message,url].filter(Boolean).join('\n')}],
    ['LinkedIn','https://www.linkedin.com/sharing/share-offsite/',{url}]
  ];
  return targets.map(([name,base,params])=>[name,base+'?'+new URLSearchParams(params)]);
}

export function setupSharing(){
  const byId=id=>document.getElementById(id);
  const dialog=byId('shareDialog'),message=byId('shareText'),url=byId('shareUrl'),status=byId('shareStatus');
  url.value=document.querySelector('link[rel="canonical"]').href;
  const links=shareLinks(url.value,'').map(([name])=>{
    const link=document.createElement('a');
    link.textContent=name;link.target='_blank';link.rel='noopener noreferrer';
    byId('shareTargets').append(link);
    return link;
  });
  function refresh(){
    shareLinks(url.value,message.value.trim()).forEach(([,href],i)=>links[i].href=href);
    status.textContent='';
  }
  byId('openShare').onclick=()=>{refresh();dialog.showModal()};
  message.oninput=refresh;
  async function copy(field,label){
    try{
      await navigator.clipboard.writeText(field.value);
      status.textContent=label+' copied.';
    }catch{
      field.focus();field.select();
      status.textContent='Selected. Use your device’s Copy command.';
    }
  }
  byId('copyShareUrl').onclick=()=>copy(url,'Link');
  byId('copyShareText').onclick=()=>copy(message,'Message');
}
