import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

let pass=0;
async function check(name,fn){
  try{await fn();pass+=1;console.log(`PASS ${name}`);}
  catch(error){console.error(`FAIL ${name}:`,error?.message||error);process.exitCode=1;}
}

const media=await fs.readFile(new URL('../public/assets/companion-ephemeral-media.js',import.meta.url),'utf8');
const styles=await fs.readFile(new URL('../public/assets/styles.css',import.meta.url),'utf8');

await check('013B work package and media version are declared',()=>{
  assert.match(media,/const VERSION = "companion-temp-media-014b"/);
  assert.match(media,/"VOICE-TRANSCRIPT-PREFERENCE-013B"/);
  assert.match(media,/"MEDIA-GALLERY-013A"/);
});

await check('review-before-send preference defaults ON and is persisted locally',()=>{
  assert.match(media,/VOICE_REVIEW_STORAGE_KEY = "acms\.companion\.voice\.review-before-send\.v1"/);
  assert.match(media,/if\(value==="0"\)return false;if\(value==="1"\)return true/);
  assert.match(media,/return true;\n  }\n  function syncVoiceReviewControls/);
  assert.match(media,/localStorage\.setItem\(VOICE_REVIEW_STORAGE_KEY,voiceReviewBeforeSend\?"1":"0"\)/);
});

await check('preview dialog offers explicit Jangan tampilkan lagi option',()=>{
  assert.match(media,/id="ephemeralVoicePreviewSkipFuture"/);
  assert.match(media,/Jangan tampilkan lagi sebelum dikirim/);
  assert.match(media,/mulai rekaman berikutnya hasil transkripsi yang berhasil akan langsung dikirim otomatis/);
});

await check('preview preference is reversible from the plus menu',()=>{
  assert.match(media,/data-media-action="voice-review-toggle"/);
  assert.match(media,/Tinjau transkripsi: Aktif/);
  assert.match(media,/Kirim otomatis setelah transkripsi: Aktif/);
  assert.match(media,/setVoiceReviewBeforeSend\(!shouldReviewVoiceTranscript\(\)\)/);
});

await check('normal review path still shows editable transcript and manual send',()=>{
  assert.match(media,/if\(shouldReviewVoiceTranscript\(\)\)\{showVoicePreview\(persona,clean,temporaryMedia\)/);
  assert.match(media,/ephemeralVoicePreviewText/);
  assert.match(media,/id="ephemeralVoicePreviewSend"/);
  assert.match(media,/sendVoiceTranscript\(target,text,\{temporaryMedia:ref\}\)/);
});

await check('review-off path skips preview and automatically sends transcript',()=>{
  assert.match(media,/traceAudio\(persona,"PREVIEW_SKIPPED"/);
  assert.match(media,/sendVoiceTranscript\(persona,clean,\{automatic:true,temporaryMedia,requestId\}\)/);
  assert.match(media,/AUTO_SEND_REQUESTED/);
  assert.match(media,/AUTO_SEND_OK/);
});

await check('automatic transcript uses the canonical Ami and Fifi Fafa send functions',()=>{
  assert.match(media,/persona==="ami"\?await window\.ACMSCompanionAmiChat\?\.sendMessage\?\.\(clean\):await window\.ACMSCompanionChat\?\.sendMessage\?\.\(clean,persona\)/);
});

await check('failed automatic send fails safe back to preview instead of losing text',()=>{
  assert.match(media,/if\(sent!==true\)throw Object\.assign/);
  assert.match(media,/AUTO_SEND_FAILED/);
  assert.match(media,/showVoicePreview\(persona,clean,temporaryMedia\)/);
  assert.match(media,/Kirim otomatis belum berhasil\. Transkripsi ditampilkan agar tidak hilang\./);
});

await check('empty transcript never auto-sends',()=>{
  const empty=media.indexOf('if(!clean){showVoicePreview(persona,"",temporaryMedia)');
  const auto=media.indexOf('sendVoiceTranscript(persona,clean,{automatic:true,temporaryMedia,requestId})');
  assert.ok(empty>0 && auto>empty);
});

await check('consent retry transcription uses the same preference-aware completion path',()=>{
  assert.match(media,/if\(retry\.capability==="transcription"\)\{\n\s*pendingRetry\[persona\]=null;renderPending\(persona\);await handleVoiceTranscriptReady/);
});

await check('direct recorder transcription uses the same preference-aware completion path',()=>{
  assert.match(media,/traceAudio\(persona,"TRANSCRIPT_READY"[^\n]+await handleVoiceTranscriptReady\(persona,String\(data\.output_text\|\|""\),data\.temporary_media,runtime,requestId\)/);
});

await check('preference API is exposed without exposing transcript content',()=>{
  assert.match(media,/setVoiceReviewBeforeSend,getAudioTrace/);
  assert.match(media,/voice_review_before_send:voiceReviewBeforeSend/);
  assert.doesNotMatch(media,/audioTrace\[[^\]]+\]\.push\([^\n]*(text|transcript)/i);
});

await check('preview preference UI has dedicated styling without changing composer geometry',()=>{
  assert.match(styles,/\.ephemeral-voice-preview-preference\{/);
  assert.match(styles,/\.ephemeral-voice-preview-preference-note\{/);
  assert.match(styles,/grid-template-columns:26px minmax\(0,1fr\) auto/);
});

await check('013A Camera and Gallery behavior remains present',()=>{
  assert.match(media,/data-media-action="vision-camera"/);
  assert.match(media,/data-media-action="vision-gallery"/);
  assert.match(media,/cameraInput=makeFileInput\(\{accept:IMAGE_ACCEPT,captureMode:"environment"/);
  assert.match(media,/galleryInput=makeFileInput\(\{accept:IMAGE_ACCEPT,source:`\$\{persona\}-vision-gallery`/);
});

await check('voice change applies to all three personas through the shared canonical media owner',()=>{
  for(const persona of ['ami','fifi','fafa'])assert.match(media,new RegExp(`attachPersona\\("${persona}"\\)`));
  assert.equal((media.match(/function handleVoiceTranscriptReady\(/g)||[]).length,1);
});

await check('existing microphone capture and 50 MB media contracts remain intact',()=>{
  assert.match(media,/navigator\.mediaDevices\.getUserMedia\(\{audio:true\}\)/);
  assert.match(media,/MediaRecorder/);
  assert.match(media,/const MAX_MEDIA_UPLOAD_BYTES = 50 \* 1024 \* 1024/);
  assert.match(media,/TEMP_UPLOAD_REQUESTED/);
  assert.match(media,/TRANSCRIPT_READY/);
});

if(process.exitCode)process.exit(process.exitCode);
console.log(`\nVOICE-TRANSCRIPT-PREFERENCE-013B under 014B: ${pass}/16 PASS`);
