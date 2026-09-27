(()=>{
  "use strict";

  const VERSION="arbor-document-reader-025";
  const PDFJS_MODULE_URL="https://cdn.jsdelivr.net/npm/pdfjs-dist@5.6.205/build/pdf.min.mjs";
  const PDFJS_WORKER_URL="https://cdn.jsdelivr.net/npm/pdfjs-dist@5.6.205/build/pdf.worker.min.mjs";
  const TESSERACT_SCRIPT_URL="https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.min.js";
  const MAX_LOCAL_BYTES=100*1024*1024;
  const el=id=>document.getElementById(id);

  let pdfjsPromise=null;
  let tesseractPromise=null;
  let pdfDoc=null;
  let pageNumber=1;
  let zoom=1;
  let renderTask=null;
  let localUrl="";
  let localFileName="";
  let downloadUrl="";
  let sourceMode="none";

  function status(text,kind=""){
    const node=el("learningDocumentStatus");
    if(!node)return;
    node.textContent=String(text||"");
    if(kind)node.dataset.kind=kind;
    else delete node.dataset.kind;
  }

  function drive(url){
    if(!["drive.google.com","docs.google.com"].includes(url.hostname.toLowerCase()))return null;
    const match=url.pathname.match(/\/file\/d\/([A-Za-z0-9_-]{10,})/);
    const fileId=match?.[1]||url.searchParams.get("id")||"";
    if(!/^[A-Za-z0-9_-]{10,200}$/.test(fileId))return null;
    return {
      fileId,
      preview:"https://drive.google.com/file/d/"+fileId+"/preview",
      download:"https://drive.google.com/uc?export=download&id="+encodeURIComponent(fileId)
    };
  }

  function normalizeRemote(value){
    let url;
    try{url=new URL(String(value||"").trim());}catch{return null;}
    if(url.protocol!=="https:"||url.username||url.password)return null;
    const googleDrive=drive(url);
    const likelyPdf=/\.pdf$/i.test(url.pathname)||/(?:^|[?&])(format|type)=pdf(?:&|$)/i.test(url.search);
    return googleDrive
      ? {kind:"drive",fileId:googleDrive.fileId,preview:googleDrive.preview,download:googleDrive.download,url:url.toString(),frameSafe:true}
      : {kind:"direct",preview:url.toString(),download:url.toString(),url:url.toString(),frameSafe:likelyPdf};
  }

  async function pdfjs(){
    if(pdfjsPromise)return pdfjsPromise;
    status("Memuat mesin PDF…","working");
    pdfjsPromise=import(PDFJS_MODULE_URL).then(module=>{
      if(!module?.getDocument)throw Error("PDFJS_INVALID_MODULE");
      module.GlobalWorkerOptions.workerSrc=PDFJS_WORKER_URL;
      return module;
    }).catch(error=>{
      pdfjsPromise=null;
      throw error;
    });
    return pdfjsPromise;
  }

  async function tess(){
    if(window.Tesseract?.recognize)return window.Tesseract;
    if(tesseractPromise)return tesseractPromise;
    status("Memuat OCR lokal…","working");
    tesseractPromise=new Promise((resolve,reject)=>{
      const script=document.createElement("script");
      script.src=TESSERACT_SCRIPT_URL;
      script.async=true;
      script.crossOrigin="anonymous";
      script.referrerPolicy="no-referrer";
      script.onload=()=>window.Tesseract?.recognize?resolve(window.Tesseract):reject(Error("TESSERACT_INVALID_RUNTIME"));
      script.onerror=()=>reject(Error("TESSERACT_LOAD_FAILED"));
      document.head.appendChild(script);
    }).catch(error=>{
      tesseractPromise=null;
      throw error;
    });
    return tesseractPromise;
  }

  function reset(){
    renderTask?.cancel?.();
    renderTask=null;
    pdfDoc?.destroy?.();
    pdfDoc=null;
    pageNumber=1;
    zoom=1;
    sourceMode="none";
    downloadUrl="";
    localFileName="";
    if(localUrl){
      URL.revokeObjectURL(localUrl);
      localUrl="";
    }
    const canvas=el("learningDocumentCanvas");
    const frameNode=el("learningDocumentFrame");
    const placeholder=el("learningDocumentPlaceholder");
    if(canvas)canvas.hidden=true;
    if(frameNode){
      frameNode.hidden=true;
      frameNode.removeAttribute("src");
    }
    if(placeholder)placeholder.hidden=false;
    el("learningDocumentPageInput").value="1";
    el("learningDocumentPageCount").textContent="/ 0";
    el("learningDocumentZoomValue").textContent="100%";
    el("learningDocumentDownload").disabled=true;
    el("learningDocumentTextPanel").classList.add("hidden");
    el("learningDocumentTextOutput").textContent="";
  }

  async function render(next=pageNumber){
    if(!pdfDoc)return;
    pageNumber=Math.max(1,Math.min(pdfDoc.numPages,Number(next)||1));
    const page=await pdfDoc.getPage(pageNumber);
    const viewport=page.getViewport({scale:Math.max(.6,Math.min(3.2,1.25*zoom))});
    const canvas=el("learningDocumentCanvas");
    const context=canvas.getContext("2d",{alpha:false});
    canvas.width=Math.ceil(viewport.width);
    canvas.height=Math.ceil(viewport.height);
    canvas.hidden=false;
    el("learningDocumentFrame").hidden=true;
    el("learningDocumentPlaceholder").hidden=true;
    renderTask?.cancel?.();
    renderTask=page.render({canvasContext:context,viewport});
    await renderTask.promise.catch(error=>{
      if(error?.name!=="RenderingCancelledException")throw error;
    });
    renderTask=null;
    el("learningDocumentPageInput").value=String(pageNumber);
    el("learningDocumentPageCount").textContent="/ "+pdfDoc.numPages;
    el("learningDocumentZoomValue").textContent=Math.round(zoom*100)+"%";
    status("Halaman "+pageNumber+" dari "+pdfDoc.numPages+" siap.");
  }

  async function openPdfBytes(bytes,{mode="pdfjs",readyMessage=""}={}){
    if(!(bytes instanceof ArrayBuffer)||!bytes.byteLength)throw Error("PDF_BYTES_EMPTY");
    const module=await pdfjs();
    pdfDoc=await module.getDocument({data:new Uint8Array(bytes)}).promise;
    sourceMode=mode;
    el("learningDocumentDownload").disabled=false;
    await render(1);
    if(readyMessage)status(readyMessage);
  }

  async function local(file){
    if(!file)return;
    if(file.size>MAX_LOCAL_BYTES){
      status("PDF melebihi 100 MB.","error");
      return;
    }
    reset();
    localUrl=URL.createObjectURL(file);
    localFileName=String(file.name||"arbor-vitae-document.pdf").replace(/[\\/:*?"<>|]+/g,"_").slice(0,160)||"arbor-vitae-document.pdf";
    downloadUrl=localUrl;
    try{
      await openPdfBytes(await file.arrayBuffer(),{
        mode:"pdfjs",
        readyMessage:(file.name||"PDF")+" dibuka lokal; tidak diunggah ke backend Arbor Vitae."
      });
    }catch(error){
      reset();
      status("PDF gagal dibuka: "+String(error?.message||error),"error");
    }
  }

  function frame(source,message){
    reset();
    sourceMode=source.kind;
    downloadUrl=source.download;
    const frameNode=el("learningDocumentFrame");
    frameNode.src=source.preview;
    frameNode.hidden=false;
    el("learningDocumentPlaceholder").hidden=true;
    el("learningDocumentDownload").disabled=false;
    status(message);
  }

  async function openDrive(source){
    reset();
    downloadUrl=source.download;
    el("learningDocumentDownload").disabled=false;
    try{
      const requestDrive=window.ACMS_APP_BRIDGE?.requestLearningDocumentDrive;
      if(typeof requestDrive!=="function")throw Error("DRIVE_BRIDGE_UNAVAILABLE");
      status("Mengambil PDF Google Drive untuk reader Arbor Vitae…","working");
      const bytes=await requestDrive(source.fileId);
      downloadUrl=source.download;
      await openPdfBytes(bytes,{
        mode:"drive-pdfjs",
        readyMessage:"Google Drive dibuka langsung di Arbor Vitae. Ekstraksi teks dan OCR halaman tersedia."
      });
    }catch(_error){
      frame(source,"Rendering langsung Google Drive belum tersedia; beralih ke preview tertanam. Tombol Unduh tetap dapat digunakan.");
    }
  }

  async function remote(raw){
    const source=normalizeRemote(raw);
    if(!source){
      status("Gunakan tautan HTTPS tanpa kredensial.","error");
      return;
    }
    if(source.kind==="drive"){
      await openDrive(source);
      return;
    }
    reset();
    try{
      const module=await pdfjs();
      pdfDoc=await module.getDocument({url:source.url,withCredentials:false}).promise;
      sourceMode="pdfjs";
      downloadUrl=source.download;
      el("learningDocumentDownload").disabled=false;
      await render(1);
    }catch{
      downloadUrl=source.download;
      el("learningDocumentDownload").disabled=false;
      if(source.frameSafe)frame(source,"Server tidak mengizinkan rendering langsung; beralih ke preview PDF browser.");
      else status("Tautan tidak dapat diverifikasi sebagai PDF untuk preview tertanam. Gunakan Unduh untuk membukanya di luar reader.","error");
    }
  }

  async function extract(){
    if(!pdfDoc){
      status("Ekstraksi teks hanya tersedia untuk PDF yang dirender langsung.","error");
      return;
    }
    try{
      const page=await pdfDoc.getPage(pageNumber);
      const content=await page.getTextContent();
      const text=(content.items||[]).map(item=>String(item?.str||"")).filter(Boolean).join(" ").replace(/\s+/g," ").trim();
      el("learningDocumentTextOutput").textContent=text||"[Text layer kosong; gunakan OCR halaman.]";
      el("learningDocumentTextPanel").classList.remove("hidden");
      status(text?"Teks native berhasil diekstrak.":"Text layer kosong; OCR disarankan.");
    }catch(error){
      status("Ekstraksi teks gagal: "+String(error?.message||error),"error");
    }
  }

  async function ocr(){
    const canvas=el("learningDocumentCanvas");
    if(!pdfDoc||canvas.hidden){
      status("OCR lokal memerlukan halaman PDF yang dirender di canvas.","error");
      return;
    }
    try{
      const Tesseract=await tess();
      const result=await Tesseract.recognize(canvas,"eng+ind",{
        logger:event=>{
          if(event?.status&&Number.isFinite(event.progress)){
            status("OCR: "+event.status+" "+Math.round(event.progress*100)+"%","working");
          }
        }
      });
      const text=String(result?.data?.text||"").trim();
      el("learningDocumentTextOutput").textContent=text||"[OCR tidak menemukan teks.]";
      el("learningDocumentTextPanel").classList.remove("hidden");
      status(text?"OCR halaman selesai di perangkat.":"OCR selesai tanpa teks.");
    }catch(error){
      status("OCR gagal: "+String(error?.message||error),"error");
    }
  }

  function open(){
    el("learningDocumentReader").classList.remove("hidden");
    el("learningDocumentReader").setAttribute("aria-hidden","false");
    el("learningDocumentFileInput")?.focus({preventScroll:true});
  }

  function close(){
    el("learningDocumentReader").classList.add("hidden");
    el("learningDocumentReader").setAttribute("aria-hidden","true");
    reset();
    status("Pilih PDF lokal atau masukkan tautan HTTPS.");
    el("learningOpenDocumentReaderButton")?.focus({preventScroll:true});
  }

  function init(){
    if(!el("learningDocumentReader"))return;
    reset();
    el("learningOpenDocumentReaderButton")?.addEventListener("click",open);
    el("learningDocumentReaderClose")?.addEventListener("click",close);
    el("learningDocumentFileInput")?.addEventListener("change",event=>{
      const file=event.target.files?.[0];
      if(file)void local(file);
      event.target.value="";
    });
    el("learningDocumentOpenUrlButton")?.addEventListener("click",()=>void remote(el("learningDocumentUrlInput")?.value));
    el("learningDocumentPrevPage")?.addEventListener("click",()=>void render(pageNumber-1));
    el("learningDocumentNextPage")?.addEventListener("click",()=>void render(pageNumber+1));
    el("learningDocumentPageInput")?.addEventListener("change",event=>void render(event.target.value));
    el("learningDocumentZoomOut")?.addEventListener("click",()=>{
      zoom=Math.max(.6,Math.round((zoom-.1)*10)/10);
      void render();
    });
    el("learningDocumentZoomIn")?.addEventListener("click",()=>{
      zoom=Math.min(2.4,Math.round((zoom+.1)*10)/10);
      void render();
    });
    el("learningDocumentExtractText")?.addEventListener("click",()=>void extract());
    el("learningDocumentOcrPage")?.addEventListener("click",()=>void ocr());
    el("learningDocumentDownload")?.addEventListener("click",()=>{
      if(!downloadUrl)return;
      const anchor=document.createElement("a");
      anchor.href=downloadUrl;
      anchor.target="_blank";
      anchor.rel="noopener noreferrer";
      if(localUrl&&downloadUrl===localUrl)anchor.download=localFileName||"arbor-vitae-document.pdf";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
    });
    el("learningDocumentCopyText")?.addEventListener("click",async()=>{
      try{
        await navigator.clipboard.writeText(el("learningDocumentTextOutput")?.textContent||"");
        status("Teks disalin.");
      }catch{
        status("Penyalinan otomatis ditolak browser.","error");
      }
    });
    document.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&!el("learningDocumentReader").classList.contains("hidden")){
        event.preventDefault();
        close();
      }
    });
  }

  document.readyState==="loading"
    ? document.addEventListener("DOMContentLoaded",init,{once:true})
    : init();

  window.ArborDocumentReader=Object.freeze({
    version:VERSION,
    open,
    close,
    normalizeRemote,
    getState:()=>Object.freeze({
      sourceMode,
      pageNumber,
      pageCount:Number(pdfDoc?.numPages||0),
      zoom,
      pdfLoaded:Boolean(pdfDoc)
    })
  });
})();