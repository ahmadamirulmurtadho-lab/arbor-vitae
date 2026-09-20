(() => {
  "use strict";

  const VERSION="ami-local-003-asia-pacific-kemenkes-macro";
  const FIELD_IDS=Object.freeze({
    age:"amiAge",sex:"amiSex",weight_kg:"amiWeightKg",height_cm:"amiHeightCm",activity_level:"amiActivityLevel",
    systolic_bp:"amiSystolicBp",diastolic_bp:"amiDiastolicBp",total_cholesterol:"amiTotalCholesterol",
    ldl:"amiLdl",hdl:"amiHdl",triglycerides:"amiTriglycerides",examination_date:"amiExaminationDate"
  });
  let initialized=false,loadedOwnerId="";

  const el=(id)=>document.getElementById(id);
  const engine=()=>window.ACMSCompanionAmiWellnessEngine;
  const profileOwner=()=>window.ACMSCompanionAmiProfile;
  function ownerId(){return String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||"").trim();}
  function status(message,state=""){
    const node=el("amiProfileStatus");if(!node)return;node.textContent=String(message||"");
    if(state)node.dataset.state=state;else delete node.dataset.state;
  }
  function collectProfile(){
    const value={};for(const [field,id] of Object.entries(FIELD_IDS))value[field]=el(id)?.value??"";return value;
  }
  function fillProfile(profile){
    if(!profile)return;
    for(const field of ["age","sex","weight_kg","height_cm","activity_level"]){const node=el(FIELD_IDS[field]);if(node)node.value=profile[field]??"";}
    for(const field of ["systolic_bp","diastolic_bp","total_cholesterol","ldl","hdl","triglycerides","examination_date"]){const node=el(FIELD_IDS[field]);if(node)node.value=profile.records?.[field]??"";}
  }
  function numberText(value,digits=1){
    if(value===null||value===undefined||!Number.isFinite(Number(value)))return"Belum tersedia";
    return new Intl.NumberFormat("id-ID",{minimumFractionDigits:digits,maximumFractionDigits:digits}).format(Number(value));
  }
  function setResult(id,value,unit,digits=1){const node=el(id);if(node)node.textContent=value===null||value===undefined?"Belum tersedia":`${numberText(value,digits)} ${unit}`;}
  function setRangeResult(id,minValue,maxValue,minPercent,maxPercent,digits=1){
    const node=el(id);if(!node)return;
    if(!Number.isFinite(Number(minValue))||!Number.isFinite(Number(maxValue))){node.textContent="Belum tersedia";return;}
    node.textContent=`${numberText(minValue,digits)}–${numberText(maxValue,digits)} g/hari (${numberText(minPercent,0)}–${numberText(maxPercent,0)}% energi)`;
  }
  function renderResults(result){
    el("amiResults")?.removeAttribute("hidden");
    setResult("amiResultTdee",result.tdee_kcal,"kcal/hari",0);
    setRangeResult("amiResultCarbohydrate",result.carbohydrate_g_min,result.carbohydrate_g_max,result.carbohydrate_percent_min,result.carbohydrate_percent_max,1);
    setRangeResult("amiResultProtein",result.protein_g_min,result.protein_g_max,result.protein_percent_min,result.protein_percent_max,1);
    setRangeResult("amiResultFat",result.fat_g_min,result.fat_g_max,result.fat_percent_min,result.fat_percent_max,1);
    setResult("amiResultSugar",result.free_sugar_max_g,"g/hari",1);
    setResult("amiResultFibre",result.fibre_g,"g/hari",0);
    setResult("amiResultWater",result.water_ml,"mL/hari",0);
    setResult("amiResultBmi",result.bmi,"",1);
    const category=el("amiResultBmiCategory");if(category)category.textContent=result.bmi_category_label||"Belum tersedia";
    setResult("amiResultBmr",result.bmr_kcal,"kcal/hari",0);
    const akgGroup=el("amiResultAkgGroup");if(akgGroup)akgGroup.textContent=result.akg?.status==="verified"?result.akg.group:"Belum tersedia";
    const akgEnergy=el("amiResultAkgEnergy");if(akgEnergy)akgEnergy.textContent=result.akg?.status==="verified"?`${numberText(result.akg.energy_kcal,0)} kcal/hari`:"Belum tersedia";
    const akgProtein=el("amiResultAkgProtein");if(akgProtein)akgProtein.textContent=result.akg?.status==="verified"?`${numberText(result.akg.protein_g,0)} g/hari`:"Belum tersedia";
    const akg=el("amiAkgStatus");if(akg)akg.textContent=result.akg.status==="verified"
      ? `Acuan AKG kelompok ${result.akg.group}; TDEE tetap estimasi individual dari profil tubuh dan aktivitas.`
      : "Acuan AKG belum tersedia untuk kelompok usia/jenis kelamin ini.";
  }
  function setBusy(active){const button=el("amiSaveCalculateButton");if(!button)return;button.disabled=Boolean(active);button.textContent=active?"Menyimpan…":"Simpan & hitung";}
  async function submit(event){
    event.preventDefault();setBusy(true);status("Memvalidasi Health Profile…");
    try{
      const normalized=profileOwner().normalizeProfile(collectProfile());
      const result=engine().calculate(normalized);
      await profileOwner().save(normalized);
      renderResults(result);loadedOwnerId=ownerId();status("Health Profile tersimpan terenkripsi di perangkat ini.","ready");
    }catch(error){status(error?.message||"Health Profile belum dapat diproses.","error");}
    finally{setBusy(false);}
  }
  async function onOpen(){
    init();
    if(window.ACMSAccountFeaturePolicy?.allows?.("dokter_ami")===false){status(window.ACMSAccountFeaturePolicy?.notifyBlocked?.("dokter_ami")||"Dokter Ami sedang tidak tersedia.","error");return;}
    el("amiLocalShell")?.removeAttribute("hidden");
    el("amiChatShell")?.setAttribute("hidden","");
    el("amiAdminChatShell")?.setAttribute("hidden","");
    const current=ownerId();if(!current){status("Login diperlukan untuk membuka Health Profile.","error");return;}
    if(loadedOwnerId===current)return;
    status("Memuat Health Profile pribadi…");
    try{
      const saved=await profileOwner().load();
      if(saved){fillProfile(saved);renderResults(engine().calculate(saved));status("Health Profile pribadi dipulihkan dari penyimpanan terenkripsi.","ready");}
      else status("Belum ada Health Profile tersimpan.");
      loadedOwnerId=current;
    }catch(error){status(error?.message||"Health Profile belum dapat dimuat.","error");}
  }
  function init(){
    if(initialized)return;if(!el("amiHealthProfileForm"))return;initialized=true;
    el("amiHealthProfileForm").addEventListener("submit",submit);
    el("amiChatDoctorButton")?.addEventListener("click",()=>window.ACMSCompanionAmiChat?.open?.());
    el("amiAdminChatButton")?.addEventListener("click",()=>window.ACMSCompanionAdminChat?.open?.());
    window.addEventListener("acms:session-change",()=>{loadedOwnerId="";el("amiHealthProfileForm")?.reset();el("amiResults")?.setAttribute("hidden","");status("Health Profile dikunci karena sesi akun berubah.");});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.ACMSCompanionAmiUI=Object.freeze({version:VERSION,onOpen,renderResults});
})();
