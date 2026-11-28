export function installAiHandoff($,template) {
  const idea=$('aiIdea'), description=$('aiDescription'), image=$('aiUseImage');
  const dialog=$('recipeDialog'), promptBox=$('recipePrompt');
  function update(){
    $('aiTextChoice').hidden=image.checked;
    $('aiPhotoHelp').hidden=!image.checked;
    $('aiCustomObject').hidden=Boolean(idea.value);
    const subject=image.checked
      ? 'I will attach a reference image in this chat. Wait for the image before generating JSON, then model the object shown.'
      : idea.value ? idea.value+' with '+idea.selectedOptions[0].dataset.description+'.' : description.value.trim();
    $('aiNext').disabled=!subject;
    const prompt=template.split('\nMy object:')[0]+'\nMy object: '+subject;
    promptBox.value=prompt;
    for(const link of $('aiProviders').querySelectorAll('a')){
      const url=new URL(link.dataset.chat);
      url.searchParams.set('q',prompt);
      link.href=url.href;
    }
    $('aiInstructions').textContent=image.checked
      ? 'Open a chat, attach your photo there, then paste its JSON reply below.'
      : 'Open a chat with your prompt, then paste its JSON reply below.';
  }
  function showStep(second,skip=false){
    $('aiFirst').hidden=second;
    $('aiSecond').hidden=!second;
    $('aiChats').hidden=skip;
    $('aiStepTitle').textContent=skip?'Paste your model JSON':'2. Build your model';
    $('recipeStatus').textContent='';
    $('aiStatus').textContent='';
    $('aiPromptDetails').open=false;
    const focus=second?(skip?$('recipeInput'):$('aiProviders').querySelector('a')):(image.checked?image:idea);
    dialog.scrollTop=0;
    focus.focus({preventScroll:true});
  }
  $('importRecipe').onclick=()=>{dialog.showModal();update();showStep(false);};
  $('closeRecipe').onclick=()=>dialog.close();
  $('aiNext').onclick=()=>showStep(true);
  $('aiSkip').onclick=()=>showStep(true,true);
  $('aiBack').onclick=()=>showStep(false);
  image.onchange=idea.onchange=description.oninput=update;
  $('copyRecipePrompt').onclick=async()=>{
    try{await navigator.clipboard.writeText(promptBox.value);$('aiStatus').textContent='Prompt copied.';}
    catch{promptBox.focus();promptBox.select();$('aiStatus').textContent='Copy the selected prompt.';}
  };
  update();
}
