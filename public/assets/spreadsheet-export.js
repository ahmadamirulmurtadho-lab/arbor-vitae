(function(global){
  'use strict';

  const VERSION = '1.6.0-alpha5-r7-fix9-rc17-spreadsheet-export';
  const MIME_XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  const encoder = new TextEncoder();

  const PALETTE = Object.freeze({
    dark: '14532D',
    medium: '15803D',
    light: 'DCFCE7',
    pale: 'F0FDF4',
    border: '166534',
    text: '0F172A',
    white: 'FFFFFF'
  });

  const COLUMNS = Object.freeze([
    {key:'date', label:'Tanggal', type:'date', min:12, max:14},
    {key:'type', label:'Jenis Transaksi', type:'text', min:18, max:30},
    {key:'amount', label:'Jumlah', type:'money', min:16, max:20},
    {key:'from', label:'Treasury/Instrumen Asal', type:'text', min:20, max:30},
    {key:'to', label:'Treasury/Instrumen Tujuan', type:'text', min:20, max:30},
    {key:'category', label:'Kategori', type:'text', min:16, max:24},
    {key:'purpose', label:'Kepentingan', type:'text', min:20, max:34},
    {key:'character', label:'Karakter Pengeluaran', type:'text', min:20, max:26},
    {key:'planning', label:'Status Perencanaan', type:'text', min:18, max:24},
    {key:'evaluation', label:'Evaluasi', type:'text', min:20, max:40},
    {key:'reconciliation', label:'Rekonsiliasi', type:'text', min:20, max:40},
    {key:'notes', label:'Catatan', type:'text', min:20, max:40}
  ]);

  function xmlEscape(value){
    return String(value == null ? '' : value)
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;').replace(/'/g,'&apos;');
  }

  function sanitizeText(value){
    return String(value == null ? '' : value).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
  }

  function colName(index){
    let n=index+1, out='';
    while(n>0){ const r=(n-1)%26; out=String.fromCharCode(65+r)+out; n=Math.floor((n-1)/26); }
    return out;
  }

  function excelSerial(iso){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(String(iso||''))) return null;
    const [y,m,d]=String(iso).split('-').map(Number);
    const ms=Date.UTC(y,m-1,d)-Date.UTC(1899,11,30);
    return Math.round(ms/86400000);
  }

  function clamp(value,min,max){ return Math.min(max,Math.max(min,value)); }

  function columnWidths(rows){
    return COLUMNS.map(col=>{
      let longest=col.label.length;
      for(const row of rows){
        let value=row?.[col.key];
        if(col.type==='money' && Number.isFinite(Number(value))) value='Rp '+Math.abs(Number(value)).toLocaleString('id-ID');
        if(col.type==='date' && value) value=String(value).split('-').reverse().join('/');
        longest=Math.max(longest,...String(value??'').split(/\r?\n/).map(line=>line.length));
      }
      return clamp(Math.ceil(longest*1.05+2),col.min,col.max);
    });
  }

  function rowHeight(row,widths){
    let lines=1;
    COLUMNS.forEach((col,i)=>{
      if(col.type!=='text') return;
      const text=String(row?.[col.key]??'');
      const natural=text.split(/\r?\n/).reduce((sum,line)=>sum+Math.max(1,Math.ceil(line.length/Math.max(8,widths[i]-2))),0);
      lines=Math.max(lines,natural);
    });
    return clamp(18+(lines-1)*14,20,76);
  }

  function stylesXml(){
    const border=`<border><left style="thin"><color rgb="FF${PALETTE.border}"/></left><right style="thin"><color rgb="FF${PALETTE.border}"/></right><top style="thin"><color rgb="FF${PALETTE.border}"/></top><bottom style="thin"><color rgb="FF${PALETTE.border}"/></bottom><diagonal/></border>`;
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="2"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/><numFmt numFmtId="165" formatCode="&quot;Rp&quot; #,##0;[Red]-&quot;Rp&quot; #,##0"/></numFmts>
<fonts count="4">
<font><sz val="11"/><name val="Aptos"/><family val="2"/><color rgb="FF${PALETTE.text}"/></font>
<font><b/><sz val="16"/><name val="Aptos Display"/><family val="2"/><color rgb="FF${PALETTE.white}"/></font>
<font><b/><sz val="11"/><name val="Aptos"/><family val="2"/><color rgb="FF${PALETTE.white}"/></font>
<font><b/><sz val="11"/><name val="Aptos"/><family val="2"/><color rgb="FF${PALETTE.dark}"/></font>
</fonts>
<fills count="6"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${PALETTE.dark}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${PALETTE.medium}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${PALETTE.light}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${PALETTE.pale}"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>${border}</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="12">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center"/></xf>
<xf numFmtId="0" fontId="3" fillId="4" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="164" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="5" borderId="1" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="5" borderId="1" xfId="0" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles><dxfs count="0"/><tableStyles count="0" defaultTableStyle="TableStyleMedium4" defaultPivotStyle="PivotStyleLight16"/>
</styleSheet>`;
  }

  function inlineCell(ref,value,style){
    const text=xmlEscape(sanitizeText(value));
    return `<c r="${ref}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
  }
  function numberCell(ref,value,style){
    const n=Number(value);
    return Number.isFinite(n)?`<c r="${ref}" s="${style}"><v>${n}</v></c>`:inlineCell(ref,'',style===8?4:5);
  }

  function sheetXml(rows,title,subtitle){
    const widths=columnWidths(rows);
    const lastCol=colName(COLUMNS.length-1);
    const headerRow=4;
    const lastRow=Math.max(headerRow,headerRow+rows.length);
    const cols=widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join('');
    const titleCell=inlineCell('A1',title,1);
    const subtitleCell=inlineCell('A2',subtitle,2);
    const headers=COLUMNS.map((col,i)=>inlineCell(`${colName(i)}${headerRow}`,col.label,3)).join('');
    const body=rows.map((row,rowIndex)=>{
      const excelRow=headerRow+1+rowIndex;
      const alt=rowIndex%2===1;
      const height=rowHeight(row,widths);
      const cells=COLUMNS.map((col,colIndex)=>{
        const ref=`${colName(colIndex)}${excelRow}`;
        const value=row?.[col.key];
        if(col.type==='date'){
          const serial=excelSerial(value);
          return serial==null?inlineCell(ref,value,alt?7:6):numberCell(ref,serial,alt?7:6);
        }
        if(col.type==='money') return numberCell(ref,value,alt?9:8);
        const centered=['character','planning'].includes(col.key);
        return inlineCell(ref,value,centered?(alt?11:10):(alt?5:4));
      }).join('');
      return `<row r="${excelRow}" ht="${height}" customHeight="1">${cells}</row>`;
    }).join('');

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<dimension ref="A1:${lastCol}${lastRow}"/>
<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A5" sqref="A5"/></sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="18"/><cols>${cols}</cols><sheetData>
<row r="1" ht="28" customHeight="1">${titleCell}</row><row r="2" ht="22" customHeight="1">${subtitleCell}</row><row r="3" ht="8" customHeight="1"></row><row r="4" ht="34" customHeight="1">${headers}</row>${body}
</sheetData>
<autoFilter ref="A4:${lastCol}${lastRow}"/><mergeCells count="2"><mergeCell ref="A1:${lastCol}1"/><mergeCell ref="A2:${lastCol}2"/></mergeCells>
<pageMargins left="0.3" right="0.3" top="0.5" bottom="0.5" header="0.2" footer="0.2"/><pageSetup orientation="landscape" fitToWidth="1" fitToHeight="0"/>
</worksheet>`;
  }

  function contentTypesXml(){return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`;}
  function rootRelsXml(){return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`;}
  function workbookXml(sheetName){return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="14000"/></bookViews><sheets><sheet name="${xmlEscape(sheetName)}" sheetId="1" r:id="rId1"/></sheets><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>`;}
  function workbookRelsXml(){return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;}
  function coreXml(title){const now=new Date().toISOString();return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:dcmitype="http://purl.org/dc/dcmitype/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEscape(title)}</dc:title><dc:creator>ACMS Personalized Treasury</dc:creator><cp:lastModifiedBy>ACMS Personalized Treasury</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;}
  function appXml(sheetName){return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties" xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><Application>ACMS Personalized Treasury</Application><DocSecurity>0</DocSecurity><ScaleCrop>false</ScaleCrop><HeadingPairs><vt:vector size="2" baseType="variant"><vt:variant><vt:lpstr>Worksheets</vt:lpstr></vt:variant><vt:variant><vt:i4>1</vt:i4></vt:variant></vt:vector></HeadingPairs><TitlesOfParts><vt:vector size="1" baseType="lpstr"><vt:lpstr>${xmlEscape(sheetName)}</vt:lpstr></vt:vector></TitlesOfParts></Properties>`;}

  let crcTable=null;
  function getCrcTable(){
    if(crcTable) return crcTable;
    crcTable=new Uint32Array(256);
    for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=(c&1)?(0xEDB88320^(c>>>1)):(c>>>1);crcTable[n]=c>>>0;}
    return crcTable;
  }
  function crc32(bytes){let c=0xFFFFFFFF,table=getCrcTable();for(const b of bytes)c=table[(c^b)&0xFF]^(c>>>8);return (c^0xFFFFFFFF)>>>0;}
  function u16(view,off,val){view.setUint16(off,val,true);} function u32(view,off,val){view.setUint32(off,val>>>0,true);}
  function concat(parts){const total=parts.reduce((s,p)=>s+p.length,0),out=new Uint8Array(total);let off=0;for(const p of parts){out.set(p,off);off+=p.length;}return out;}

  function zipStore(files){
    const locals=[],centrals=[];let offset=0;
    files.forEach(file=>{
      const name=encoder.encode(file.name),data=typeof file.data==='string'?encoder.encode(file.data):file.data,crc=crc32(data);
      const lh=new Uint8Array(30);const lv=new DataView(lh.buffer);u32(lv,0,0x04034b50);u16(lv,4,20);u16(lv,6,0);u16(lv,8,0);u16(lv,10,0);u16(lv,12,0);u32(lv,14,crc);u32(lv,18,data.length);u32(lv,22,data.length);u16(lv,26,name.length);u16(lv,28,0);
      locals.push(lh,name,data);
      const ch=new Uint8Array(46);const cv=new DataView(ch.buffer);u32(cv,0,0x02014b50);u16(cv,4,20);u16(cv,6,20);u16(cv,8,0);u16(cv,10,0);u16(cv,12,0);u16(cv,14,0);u32(cv,16,crc);u32(cv,20,data.length);u32(cv,24,data.length);u16(cv,28,name.length);u16(cv,30,0);u16(cv,32,0);u16(cv,34,0);u16(cv,36,0);u32(cv,38,0);u32(cv,42,offset);
      centrals.push(ch,name);
      offset+=lh.length+name.length+data.length;
    });
    const central=concat(centrals),eocd=new Uint8Array(22),ev=new DataView(eocd.buffer);u32(ev,0,0x06054b50);u16(ev,4,0);u16(ev,6,0);u16(ev,8,files.length);u16(ev,10,files.length);u32(ev,12,central.length);u32(ev,16,offset);u16(ev,20,0);
    return concat([...locals,central,eocd]);
  }

  function buildTransactionsWorkbook(options={}){
    const rows=Array.isArray(options.rows)?options.rows:[];
    const title=sanitizeText(options.title||'ACMS — Buku Arus Kas');
    const subtitle=sanitizeText(options.subtitle||'Ekspor transaksi ACMS');
    const sheetName=sanitizeText(options.sheetName||'Buku Arus Kas').slice(0,31).replace(/[\\/?*\[\]:]/g,'-')||'Transaksi';
    const files=[
      {name:'[Content_Types].xml',data:contentTypesXml()},
      {name:'_rels/.rels',data:rootRelsXml()},
      {name:'docProps/core.xml',data:coreXml(title)},
      {name:'docProps/app.xml',data:appXml(sheetName)},
      {name:'xl/workbook.xml',data:workbookXml(sheetName)},
      {name:'xl/_rels/workbook.xml.rels',data:workbookRelsXml()},
      {name:'xl/styles.xml',data:stylesXml()},
      {name:'xl/worksheets/sheet1.xml',data:sheetXml(rows,title,subtitle)}
    ];
    return zipStore(files);
  }

  function downloadTransactionsWorkbook(options={}){
    const bytes=buildTransactionsWorkbook(options);
    const filename=String(options.filename||'ACMS_Transaksi.xlsx').replace(/[\\/:*?"<>|]/g,'_');
    const blob=new Blob([bytes],{type:MIME_XLSX});
    const url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1500);
    return {filename,bytes:bytes.length};
  }

  global.ACMSSpreadsheetExport=Object.freeze({VERSION,COLUMNS,buildTransactionsWorkbook,downloadTransactionsWorkbook});
})(typeof window!=='undefined'?window:globalThis);
