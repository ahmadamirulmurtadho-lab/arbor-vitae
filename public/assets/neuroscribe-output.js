(() => {
  'use strict';
  function lines(note){const cards=note.recallCards||[{question:note.question,answer:note.answer}];return [note.title||'Catatan', '',note.body,'','Sumber',...note.sources.map(s=>`${s.title||'Sumber'}${s.page?` · hlm. ${window.ArborNeuroScribeCore.pageLabel(s)}`:''}${s.menu?` · ${s.menu}`:''}${s.url?`\n${s.url}`:''}`),...cards.filter(card=>card.question||card.answer).flatMap((card,i)=>['','Pertanyaan '+(i+1),card.question,'Jawaban',card.answer])].join('\n');}
  function print(note){
    const popup=window.open('','_blank');if(!popup)throw Error('Izinkan jendela cetak pada browser, atau gunakan Unduh PDF.');
    popup.document.title=note.title||'NeuroScribe';
    const style=popup.document.createElement('style');style.textContent='@page{size:A4;margin:18mm}body{font:12pt/1.6 Georgia,serif;color:#182b21}h1{font-size:22pt}pre{font:inherit;white-space:pre-wrap;overflow-wrap:anywhere}';
    const body=popup.document.createElement('pre');body.textContent=lines(note);popup.document.head.append(style);popup.document.body.append(body);popup.document.close();popup.focus();popup.print();
  }
  async function pdf(note){
    const canvas=document.createElement('canvas');canvas.width=1240;canvas.height=1754;
    const ctx=canvas.getContext('2d'),images=[],margin=100,lineHeight=36,bottom=1630;
    if(!ctx)throw Error('Browser belum mendukung pembuatan PDF. Gunakan Cetak.');
    let y=margin,page=0;
    const start=()=>{ctx.fillStyle='#fff';ctx.fillRect(0,0,1240,1754);ctx.fillStyle='#1c3227';ctx.font='26px Georgia, serif';y=margin;};
    async function finish(){
      ctx.font='20px Arial, sans-serif';ctx.fillStyle='#526356';ctx.fillText(`NeuroScribe · ${++page}`,margin,1690);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.9));if(!blob)throw Error('PDF belum dapat dibuat.');images.push(new Uint8Array(await blob.arrayBuffer()));
    }
    start();
    for(const paragraph of lines(note).split('\n')){
      const words=paragraph.split(/(\s+)/u);let row='';
      const output=async value=>{if(y>bottom){await finish();start();}ctx.fillText(value,margin,y);y+=lineHeight;};
      for(const word of words){
        if(ctx.measureText(row+word).width<=1040){row+=word;continue;}
        if(row.trim()){await output(row.trimEnd());row='';}
        for(const char of word){if(ctx.measureText(row+char).width>1040){await output(row);row='';}row+=char;}
      }
      await output(row.trimEnd());
    }
    await finish();canvas.width=canvas.height=1;
    const enc=new TextEncoder(),chunks=[],offsets=[0];let length=0;
    const add=value=>{const chunk=typeof value==='string'?enc.encode(value):value;chunks.push(chunk);length+=chunk.length;};
    const object=(id,head,data)=>{offsets[id]=length;add(`${id} 0 obj\n${head}`);if(data){add('\nstream\n');add(data);add('\nendstream');}add('\nendobj\n');};
    add('%PDF-1.4\n');object(1,'<< /Type /Catalog /Pages 2 0 R >>');
    object(2,`<< /Type /Pages /Count ${images.length} /Kids [${images.map((_,i)=>`${3+i*3} 0 R`).join(' ')}] >>`);
    for(let i=0;i<images.length;i++){
      const id=3+i*3,stream=enc.encode('q 595.28 0 0 841.89 0 0 cm /PageImage Do Q');
      object(id,`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /PageImage ${id+1} 0 R >> >> /Contents ${id+2} 0 R >>`);
      object(id+1,`<< /Type /XObject /Subtype /Image /Width 1240 /Height 1754 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${images[i].length} >>`,images[i]);
      object(id+2,`<< /Length ${stream.length} >>`,stream);
    }
    const xref=length;add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);for(const offset of offsets.slice(1))add(`${String(offset).padStart(10,'0')} 00000 n \n`);
    add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);return new Blob(chunks,{type:'application/pdf'});
  }
  window.ArborNeuroScribeOutput=Object.freeze({print,pdf});
})();
