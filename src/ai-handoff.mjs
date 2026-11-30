import {randomAiExample} from './ai-examples.mjs';
export function installAiHandoff($,template) {
  const description=$('aiDescription'), image=$('aiUseImage'), text=$('aiUseText');
  const dialog=$('recipeDialog'), promptBox=$('recipePrompt'), json=$('recipeInput');
  const tabs=[1,2,3].map(n=>$('aiTab'+n)), panels=['aiFirst','aiSecond','aiThird'].map($);
  let step=1, jsonBack=2, previousExample='';
  function newExample(){previousExample=randomAiExample(previousExample);description.placeholder=previousExample}
  function update(){
    $('aiTextChoice').hidden=image.checked;
    $('aiPhotoHelp').hidden=!image.checked;
    const subject=image.checked
      ? 'I will attach a reference image in this chat. Wait for the image before generating JSON, then model the object shown.'
      : description.value.trim();
    $('aiNext').disabled=!subject;tabs[1].disabled=!subject;
    $('aiAcceptExample').disabled=Boolean(description.value.trim())||image.checked||!description.placeholder;
    const prompt=template.split('\nMy object:')[0]+'\nMy object: '+subject;
    promptBox.value=subject?prompt:'';
    for(const link of $('aiProviders').querySelectorAll('a')){
      const url=new URL(link.dataset.chat);
      if(subject)url.searchParams.set('q',prompt);
      link.href=url.href;
    }
    $('aiInstructions').textContent=image.checked
      ? 'Copy the prompt, open an AI bot, and attach your reference image in that chat. When it returns JSON, continue to step 3.'
      : 'Open any AI bot with your prepared prompt. If the prompt is not filled automatically, copy it using the button below. When the bot returns JSON, continue to step 3.';
  }
  function showStep(next,{focus=true}={}){
    if(next===2&&tabs[1].disabled)return;
    step=next;
    panels.forEach((panel,i)=>{panel.hidden=i!==step-1;tabs[i].setAttribute('aria-selected',String(i===step-1));tabs[i].tabIndex=i===step-1?0:-1});
    dialog.scrollTop=0;
    if(focus&&dialog.open)(step===1?(image.checked?image:description):step===2?$('aiProviders').querySelector('a'):json).focus({preventScroll:true});
  }
  function reset(){
    description.value='';json.value='';text.checked=true;image.checked=false;
    $('recipeStatus').textContent='';$('aiStatus').textContent='';$('aiPromptDetails').open=false;
    jsonBack=2;newExample();update();showStep(1,{focus:false});
  }
  $('importRecipe').onclick=()=>{if(!dialog.open){newExample();dialog.showModal();update();showStep(1);}};
  $('closeRecipe').onclick=()=>dialog.close();
  $('aiNext').onclick=()=>showStep(2);
  $('aiSkip').onclick=()=>{jsonBack=1;showStep(3)};
  $('aiBack').onclick=()=>showStep(1);
  $('aiToJson').onclick=()=>{jsonBack=2;showStep(3)};
  $('aiJsonBack').onclick=()=>showStep(jsonBack===2&&!tabs[1].disabled?2:1);
  tabs.forEach((tab,i)=>{tab.onclick=()=>{if(i===2)jsonBack=step===1?1:2;showStep(i+1)};tab.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const enabled=tabs.filter(t=>!t.disabled),index=enabled.indexOf(tab),next=e.key==='Home'?enabled[0]:e.key==='End'?enabled.at(-1):enabled[(index+(e.key==='ArrowRight'?1:-1)+enabled.length)%enabled.length];next.click();next.focus()}});
  image.onchange=text.onchange=description.oninput=update;
  function acceptExample(){
    if(image.checked||description.value.trim()||!description.placeholder)return false;
    description.value=description.placeholder;update();description.focus({preventScroll:true});
    description.setSelectionRange(description.value.length,description.value.length);return true;
  }
  description.onkeydown=e=>{if(e.key==='Tab'&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&acceptExample())e.preventDefault()};
  $('aiAcceptExample').onclick=acceptExample;
  $('aiExample').onclick=()=>{newExample();description.focus()};
  json.oninput=()=>{$('recipeStatus').textContent=''};
  $('copyRecipePrompt').onclick=async()=>{
    try{await navigator.clipboard.writeText(promptBox.value);$('aiStatus').textContent='Prompt copied.';}
    catch{$('aiPromptDetails').open=true;promptBox.focus();promptBox.select();$('aiStatus').textContent='Copy the selected prompt.';}
  };
  reset();
  return {reset};
}
