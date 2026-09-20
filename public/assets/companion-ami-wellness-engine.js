(() => {
  "use strict";

  const VERSION="ami-local-003-asia-pacific-kemenkes-macro";
  const ACTIVITY_LEVELS=Object.freeze({
    sedentary:Object.freeze({label:"Sedentary / sangat ringan",factor:1.20}),
    light:Object.freeze({label:"Ringan",factor:1.375}),
    moderate:Object.freeze({label:"Sedang",factor:1.55}),
    high:Object.freeze({label:"Tinggi",factor:1.725}),
    very_high:Object.freeze({label:"Sangat tinggi",factor:1.90})
  });
  const AKG_RULESET=Object.freeze({
    id:"akg-id-2019-full-table1-v2",
    status:"verified_full_age_year_rows",
    source_id:"PERMENKES_28_2019_AKG",
    source_scope:"Permenkes RI No. 28 Tahun 2019 Lampiran I Tabel 1",
    rows:Object.freeze([{"group":"1-3 tahun","sex":"all","age_min_years":1,"age_max_years":3,"weight_kg":13,"height_cm":92,"energy_kcal":1350,"protein_g":20,"fat_total_g":45,"omega3_g":0.7,"omega6_g":7,"carbohydrate_g":215,"fibre_g":19,"water_ml":1150},{"group":"4-6 tahun","sex":"all","age_min_years":4,"age_max_years":6,"weight_kg":19,"height_cm":113,"energy_kcal":1400,"protein_g":25,"fat_total_g":50,"omega3_g":0.9,"omega6_g":10,"carbohydrate_g":220,"fibre_g":20,"water_ml":1450},{"group":"7-9 tahun","sex":"all","age_min_years":7,"age_max_years":9,"weight_kg":27,"height_cm":130,"energy_kcal":1650,"protein_g":40,"fat_total_g":55,"omega3_g":0.9,"omega6_g":10,"carbohydrate_g":250,"fibre_g":23,"water_ml":1650},{"group":"10-12 tahun","sex":"male","age_min_years":10,"age_max_years":12,"weight_kg":36,"height_cm":145,"energy_kcal":2000,"protein_g":50,"fat_total_g":65,"omega3_g":1.2,"omega6_g":12,"carbohydrate_g":300,"fibre_g":28,"water_ml":1850},{"group":"13-15 tahun","sex":"male","age_min_years":13,"age_max_years":15,"weight_kg":50,"height_cm":163,"energy_kcal":2400,"protein_g":70,"fat_total_g":80,"omega3_g":1.6,"omega6_g":16,"carbohydrate_g":350,"fibre_g":34,"water_ml":2100},{"group":"16-18 tahun","sex":"male","age_min_years":16,"age_max_years":18,"weight_kg":60,"height_cm":168,"energy_kcal":2650,"protein_g":75,"fat_total_g":85,"omega3_g":1.6,"omega6_g":16,"carbohydrate_g":400,"fibre_g":37,"water_ml":2300},{"group":"19-29 tahun","sex":"male","age_min_years":19,"age_max_years":29,"weight_kg":60,"height_cm":168,"energy_kcal":2650,"protein_g":65,"fat_total_g":75,"omega3_g":1.6,"omega6_g":17,"carbohydrate_g":430,"fibre_g":37,"water_ml":2500},{"group":"30-49 tahun","sex":"male","age_min_years":30,"age_max_years":49,"weight_kg":60,"height_cm":166,"energy_kcal":2550,"protein_g":65,"fat_total_g":70,"omega3_g":1.6,"omega6_g":17,"carbohydrate_g":415,"fibre_g":36,"water_ml":2500},{"group":"50-64 tahun","sex":"male","age_min_years":50,"age_max_years":64,"weight_kg":60,"height_cm":166,"energy_kcal":2150,"protein_g":65,"fat_total_g":60,"omega3_g":1.6,"omega6_g":14,"carbohydrate_g":340,"fibre_g":30,"water_ml":2500},{"group":"65-80 tahun","sex":"male","age_min_years":65,"age_max_years":80,"weight_kg":58,"height_cm":164,"energy_kcal":1800,"protein_g":64,"fat_total_g":50,"omega3_g":1.6,"omega6_g":14,"carbohydrate_g":275,"fibre_g":25,"water_ml":1800},{"group":"80+ tahun","sex":"male","age_min_years":81,"age_max_years":130,"weight_kg":58,"height_cm":164,"energy_kcal":1600,"protein_g":64,"fat_total_g":45,"omega3_g":1.6,"omega6_g":14,"carbohydrate_g":235,"fibre_g":22,"water_ml":1600},{"group":"10-12 tahun","sex":"female","age_min_years":10,"age_max_years":12,"weight_kg":38,"height_cm":147,"energy_kcal":1900,"protein_g":55,"fat_total_g":65,"omega3_g":1.0,"omega6_g":10,"carbohydrate_g":280,"fibre_g":27,"water_ml":1850},{"group":"13-15 tahun","sex":"female","age_min_years":13,"age_max_years":15,"weight_kg":48,"height_cm":156,"energy_kcal":2050,"protein_g":65,"fat_total_g":70,"omega3_g":1.1,"omega6_g":11,"carbohydrate_g":300,"fibre_g":29,"water_ml":2100},{"group":"16-18 tahun","sex":"female","age_min_years":16,"age_max_years":18,"weight_kg":52,"height_cm":159,"energy_kcal":2100,"protein_g":65,"fat_total_g":70,"omega3_g":1.1,"omega6_g":11,"carbohydrate_g":300,"fibre_g":29,"water_ml":2150},{"group":"19-29 tahun","sex":"female","age_min_years":19,"age_max_years":29,"weight_kg":55,"height_cm":159,"energy_kcal":2250,"protein_g":60,"fat_total_g":65,"omega3_g":1.1,"omega6_g":12,"carbohydrate_g":360,"fibre_g":32,"water_ml":2350},{"group":"30-49 tahun","sex":"female","age_min_years":30,"age_max_years":49,"weight_kg":56,"height_cm":158,"energy_kcal":2150,"protein_g":60,"fat_total_g":60,"omega3_g":1.1,"omega6_g":12,"carbohydrate_g":340,"fibre_g":30,"water_ml":2350},{"group":"50-64 tahun","sex":"female","age_min_years":50,"age_max_years":64,"weight_kg":56,"height_cm":158,"energy_kcal":1800,"protein_g":60,"fat_total_g":50,"omega3_g":1.1,"omega6_g":11,"carbohydrate_g":280,"fibre_g":25,"water_ml":2350},{"group":"65-80 tahun","sex":"female","age_min_years":65,"age_max_years":80,"weight_kg":53,"height_cm":157,"energy_kcal":1550,"protein_g":58,"fat_total_g":45,"omega3_g":1.1,"omega6_g":11,"carbohydrate_g":230,"fibre_g":22,"water_ml":1550},{"group":"80+ tahun","sex":"female","age_min_years":81,"age_max_years":130,"weight_kg":53,"height_cm":157,"energy_kcal":1400,"protein_g":58,"fat_total_g":40,"omega3_g":1.1,"omega6_g":11,"carbohydrate_g":200,"fibre_g":20,"water_ml":1400}].map((row)=>Object.freeze(row)))
  });
  const BMI_REFERENCE=Object.freeze({
    id:"ASIA_PACIFIC_ADULT_BMI_CLASSIFICATION",
    source_id:"KEMENKES_IMT_ASIA_PASIFIK",
    source:"Kementerian Kesehatan Republik Indonesia — IMT Asia-Pasifik",
    applies_from_age:18,
    formula:"weight_kg / height_m^2",
    categories:Object.freeze([
      Object.freeze({key:"underweight",label:"Berat badan kurang",min:null,max:18.5}),
      Object.freeze({key:"normal",label:"Rentang normal",min:18.5,max:23}),
      Object.freeze({key:"overweight",label:"Kelebihan berat badan",min:23,max:25}),
      Object.freeze({key:"obesity_1",label:"Obesitas I",min:25,max:30}),
      Object.freeze({key:"obesity_2",label:"Obesitas II",min:30,max:null})
    ])
  });
  const MACRO_REFERENCE=Object.freeze({
    id:"KEMENKES_MACRO_ENERGY_RANGE_V1",
    source_id:"KEMENKES_AYOSEHAT_MACRO_ENERGY_RANGE",
    source:"Kementerian Kesehatan Republik Indonesia",
    source_scope:"Rentang makronutrien berbasis persentase total energi harian",
    carbohydrate:Object.freeze({min_percent:45,max_percent:65,kcal_per_g:4}),
    protein:Object.freeze({min_percent:10,max_percent:20,kcal_per_g:4}),
    fat:Object.freeze({min_percent:20,max_percent:25,kcal_per_g:9})
  });

  function validationError(field,message){const error=new Error(message);error.code="INVALID_PROFILE";error.field=field;return error;}
  function requiredNumber(source,field,{min,max,integer=false}){
    const raw=source?.[field];
    if(raw===null||raw===undefined||String(raw).trim()==="")throw validationError(field,`${field} wajib diisi.`);
    const value=Number(raw);if(!Number.isFinite(value))throw validationError(field,`${field} harus berupa angka finite.`);
    if(integer&&!Number.isInteger(value))throw validationError(field,`${field} harus berupa bilangan bulat.`);
    if(value<min||value>max)throw validationError(field,`${field} berada di luar rentang yang didukung (${min}–${max}).`);return value;
  }
  function validateCore(input){
    const source=input&&typeof input==="object"?input:{};const sex=String(source.sex||"").trim().toLowerCase();
    if(!["male","female"].includes(sex))throw validationError("sex","Jenis kelamin wajib dipilih dari opsi terkontrol.");
    const activityLevel=String(source.activity_level||"").trim();
    if(!Object.prototype.hasOwnProperty.call(ACTIVITY_LEVELS,activityLevel))throw validationError("activity_level","Aktivitas harian wajib dipilih dari opsi terkontrol.");
    return Object.freeze({age:requiredNumber(source,"age",{min:1,max:120,integer:true}),sex,weight_kg:requiredNumber(source,"weight_kg",{min:2,max:500}),height_cm:requiredNumber(source,"height_cm",{min:50,max:250}),activity_level:activityLevel,activity_factor:ACTIVITY_LEVELS[activityLevel].factor});
  }
  function activityFactor(level){const key=String(level||"").trim();if(!Object.prototype.hasOwnProperty.call(ACTIVITY_LEVELS,key))throw validationError("activity_level","Aktivitas harian tidak didukung.");return ACTIVITY_LEVELS[key].factor;}
  function calculateBmi(weightKg,heightCm){const metres=heightCm/100;return weightKg/(metres*metres);}
  function calculateBmiCategory(bmi,age){
    const value=Number(bmi),years=Number(age);if(!Number.isFinite(value)||!Number.isFinite(years))return Object.freeze({status:"unavailable",key:"",label:"Belum tersedia",reference_id:BMI_REFERENCE.id});
    if(years<18)return Object.freeze({status:"needs_bmi_for_age",key:"pediatric",label:"Memerlukan IMT menurut umur",reference_id:BMI_REFERENCE.id,note:"Klasifikasi IMT dewasa tidak digunakan untuk usia di bawah 18 tahun."});
    const row=BMI_REFERENCE.categories.find((item)=>(item.min===null||value>=item.min)&&(item.max===null||value<item.max));
    return Object.freeze({status:"classified",key:row?.key||"",label:row?.label||"Belum tersedia",reference_id:BMI_REFERENCE.id});
  }
  function calculateBmr(core){return core.sex==="male"?88.362+(13.397*core.weight_kg)+(4.799*core.height_cm)-(5.677*core.age):447.593+(9.247*core.weight_kg)+(3.098*core.height_cm)-(4.330*core.age);}
  function macroRangeFromEnergy(tdee,rule){
    const energy=Number(tdee),minPercent=Number(rule?.min_percent),maxPercent=Number(rule?.max_percent),kcalPerGram=Number(rule?.kcal_per_g);
    if(!Number.isFinite(energy)||!Number.isFinite(minPercent)||!Number.isFinite(maxPercent)||!Number.isFinite(kcalPerGram)||kcalPerGram<=0)return Object.freeze({min_g:null,max_g:null,min_percent:null,max_percent:null});
    return Object.freeze({min_g:(energy*(minPercent/100))/kcalPerGram,max_g:(energy*(maxPercent/100))/kcalPerGram,min_percent:minPercent,max_percent:maxPercent});
  }
  function lookupAkg(age,sex){
    const numericAge=Number(age),normalizedSex=String(sex||"").trim().toLowerCase();
    const row=AKG_RULESET.rows.find((candidate)=>(candidate.sex==="all"||candidate.sex===normalizedSex)&&numericAge>=candidate.age_min_years&&numericAge<=candidate.age_max_years)||null;
    if(!row)return Object.freeze({status:"needs-ruleset",ruleset_id:AKG_RULESET.id,source_id:AKG_RULESET.source_id,group:null});
    return Object.freeze({status:"verified",ruleset_id:AKG_RULESET.id,source_id:AKG_RULESET.source_id,group:row.group,reference_weight_kg:row.weight_kg,reference_height_cm:row.height_cm,energy_kcal:row.energy_kcal,protein_g:row.protein_g,fat_total_g:row.fat_total_g,omega3_g:row.omega3_g,omega6_g:row.omega6_g,carbohydrate_g:row.carbohydrate_g,fibre_g:row.fibre_g,water_ml:row.water_ml});
  }
  function calculate(input){
    const core=validateCore(input),bmi=calculateBmi(core.weight_kg,core.height_cm),bmiCategory=calculateBmiCategory(bmi,core.age),bmr=calculateBmr(core),tdee=bmr*core.activity_factor,akg=lookupAkg(core.age,core.sex);
    const carbohydrateRange=macroRangeFromEnergy(tdee,MACRO_REFERENCE.carbohydrate),proteinRange=macroRangeFromEnergy(tdee,MACRO_REFERENCE.protein),fatRange=macroRangeFromEnergy(tdee,MACRO_REFERENCE.fat);
    return Object.freeze({
      version:VERSION,input:core,bmi,bmi_category:bmiCategory.key,bmi_category_label:bmiCategory.label,bmi_classification:bmiCategory,
      bmr_kcal:bmr,tdee_kcal:tdee,
      carbohydrate_g_min:carbohydrateRange.min_g,carbohydrate_g_max:carbohydrateRange.max_g,carbohydrate_percent_min:carbohydrateRange.min_percent,carbohydrate_percent_max:carbohydrateRange.max_percent,
      protein_g_min:proteinRange.min_g,protein_g_max:proteinRange.max_g,protein_percent_min:proteinRange.min_percent,protein_percent_max:proteinRange.max_percent,
      fat_g_min:fatRange.min_g,fat_g_max:fatRange.max_g,fat_percent_min:fatRange.min_percent,fat_percent_max:fatRange.max_percent,
      /* Backward-compatible midpoint fields are retained for older internal consumers only; user-facing Wellness uses the explicit ranges above. */
      carbohydrate_g:(carbohydrateRange.min_g+carbohydrateRange.max_g)/2,protein_g:(proteinRange.min_g+proteinRange.max_g)/2,fat_g:(fatRange.min_g+fatRange.max_g)/2,
      free_sugar_max_g:(tdee*0.05)/4,
      fibre_g:akg.status==="verified"?akg.fibre_g:null,water_ml:akg.status==="verified"?akg.water_ml:null,
      macro_reference:MACRO_REFERENCE,akg,
      nutrition_reference:akg.status==="verified"?Object.freeze({source_id:akg.source_id,ruleset_id:akg.ruleset_id,group:akg.group,energy_kcal:akg.energy_kcal,protein_g:akg.protein_g,fat_total_g:akg.fat_total_g,omega3_g:akg.omega3_g,omega6_g:akg.omega6_g,carbohydrate_g:akg.carbohydrate_g,fibre_g:akg.fibre_g,water_ml:akg.water_ml}):null
    });
  }

  window.ACMSCompanionAmiWellnessEngine=Object.freeze({version:VERSION,activityLevels:ACTIVITY_LEVELS,akgRuleset:AKG_RULESET,bmiReference:BMI_REFERENCE,macroReference:MACRO_REFERENCE,validateCore,activityFactor,calculateBmi,calculateBmiCategory,calculateBmr,macroRangeFromEnergy,lookupAkg,calculate});
})();
