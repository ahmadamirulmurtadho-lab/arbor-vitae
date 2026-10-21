(() => {
  "use strict";

  const DB_NAME = "acms-local-music-v1";
  const DB_VERSION = 1;
  const STORE_NAME = "tracks";
  const MAX_FILE_BYTES = 5 * 1024 * 1024;
  const DEFAULT_TRACK = Object.freeze({
    id: "default",
    name: "A Gloomy Day — Kim Moongo",
    url: "./assets/audio/a-gloomy-day-default.mp3"
  });
  const DEFAULT_PREFS = Object.freeze({ enabled: true, source: "global", selectionExplicit: false, volume: 0.34, autoNext:true, repeatMode:"all" });

  const audio = new Audio();
  audio.loop = true;
  audio.preload = "metadata";

  let currentUserId = "";
  let prefs = { ...DEFAULT_PREFS };
  let localTrack = null;
  let localObjectUrl = "";
  let sharedObjectUrl = "";
  let sharedObjectMusicId = "";
  let sharedCatalog = Object.freeze({items:Object.freeze([]),global_default:null});
  let catalogState = "UNRESOLVED";
  let anonymousCatalogState = "UNRESOLVED";
  let anonymousDefault = null;
  let anonymousLoadPromise = null;
  let anonymousDefaultRevision = "";
  let anonymousLastLoadedAt = 0;
  const ANONYMOUS_DEFAULT_REFRESH_MS = 30_000;
  let currentResolvedSource = "";
  let gestureHandlersArmed = false;
  let activationSerial = 0, playbackSerial = 0, playbackError = "";
  const playHistory=[];
  let pausedByUser=false;
  let sourceController=null, loadingTrack=false;
  const audioBlobs=new Map();
  function cancelSource(){const controller=sourceController;controller?.abort();if(controller?.mediaUrl&&controller.mediaUrl===sharedObjectUrl){audio.pause();revokeSharedObjectUrl();currentResolvedSource='';}sourceController=null;loadingTrack=false;}
  function clearAudioCache(){audioBlobs.clear();}
  function mediaEvent(target,type,signal,action){
    return new Promise((resolve,reject)=>{
      const finish=error=>{clearTimeout(timer);target.removeEventListener(type,ready);target.removeEventListener('error',failed);signal.removeEventListener('abort',aborted);error?reject(error):resolve();};
      const ready=()=>finish(),failed=()=>finish(Error('MEDIA_STREAM_FAILED')),aborted=()=>finish(new DOMException('Selection changed','AbortError'));
      const timer=setTimeout(()=>finish(Error('MEDIA_STREAM_TIMEOUT')),5000);
      target.addEventListener(type,ready,{once:true});target.addEventListener('error',failed,{once:true});signal.addEventListener('abort',aborted,{once:true});
      try{if(signal.aborted)aborted();else action();}catch(error){finish(error);}
    });
  }
  async function progressiveTrack(response,descriptor,controller,serial){
    controller.progressive=true;
    const media=new MediaSource(),url=URL.createObjectURL(media);controller.mediaUrl=url;
    sharedObjectUrl=url;sharedObjectMusicId=descriptor.musicId;
    let readyResolve,readyReject;
    const ready=new Promise((resolve,reject)=>{readyResolve=resolve;readyReject=reject;});
    void (async()=>{
      const reader=response.body.getReader(),chunks=[];let total=0,stall;
      try{
        await mediaEvent(media,'sourceopen',controller.signal,()=>{audio.src=url;currentResolvedSource=url;audio.load();});
        const buffer=media.addSourceBuffer('audio/mpeg');let started=false;
        for(;;){
          clearTimeout(stall);stall=setTimeout(()=>controller.abort(),20000);
          const chunk=await reader.read();if(chunk.done)break;
          if(controller.signal.aborted||serial!==playbackSerial)throw new DOMException('Selection changed','AbortError');
          total+=chunk.value.byteLength;if(total<=5*1024*1024)chunks.push(chunk.value);else chunks.length=0;
          await mediaEvent(buffer,'updateend',controller.signal,()=>buffer.appendBuffer(chunk.value));
          if(!started){started=true;readyResolve(url);}
        }
        if(!started)throw Error('EMPTY_AUDIO');
        if(media.readyState==='open')media.endOfStream();
        if(total<=5*1024*1024&&serial===playbackSerial){audioBlobs.set(currentUserId+':'+descriptor.musicId,new Blob(chunks,{type:'audio/mpeg'}));while(audioBlobs.size>2)audioBlobs.delete(audioBlobs.keys().next().value);}
      }catch(error){
        readyReject(error);
        if(serial===playbackSerial){audio.pause();currentResolvedSource='';revokeSharedObjectUrl();playbackError='SOURCE_UNAVAILABLE';setStatus('Unduhan musik terputus. Tekan Putar untuk mencoba lagi.');render();}
      }finally{clearTimeout(stall);await reader.cancel().catch(()=>{});if(sourceController===controller)sourceController=null;}
    })();
    return ready;
  }

  const el = (id) => document.getElementById(id);
  const featureAllowed=()=>window.ACMSAccountFeaturePolicy?.allows?.("music")!==false;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const userSettingsKey = (userId) => `acms:music:settings:${userId}`;

  function notify(message, type = "info", duration = 4500) {
    try {
      window.ACMS_APP_BRIDGE?.notify?.(message, type, duration);
    } catch {}
  }

  function loadPrefs(userId) {
    if (!userId) return { ...DEFAULT_PREFS };
    try {
      const parsed = JSON.parse(localStorage.getItem(userSettingsKey(userId)) || "null");
      const rawSource=String(parsed?.source||""),source=rawSource==="local"?"local":rawSource.startsWith("shared:")?rawSource:rawSource==="builtin:default"?rawSource:"global";
      return {
        autoNext: parsed?.autoNext !== false,
        repeatMode:parsed?.repeatMode==='shuffle'?'shuffle':'all',
        enabled: parsed?.enabled !== false,
        source,
        selectionExplicit:source==="global"?false:parsed?.selectionExplicit!==false,
        volume: clamp(Number.isFinite(Number(parsed?.volume)) ? Number(parsed.volume) : DEFAULT_PREFS.volume, 0, 1)
      };
    } catch {
      return { ...DEFAULT_PREFS };
    }
  }

  function savePrefs() {
    if (!currentUserId) return;
    try {
      localStorage.setItem(userSettingsKey(currentUserId), JSON.stringify({
        autoNext:prefs.autoNext!==false, repeatMode:prefs.repeatMode||"all",
        enabled: Boolean(prefs.enabled),
        source: String(prefs.source||"global"),
        selectionExplicit:Boolean(prefs.selectionExplicit),
        volume: clamp(Number(prefs.volume) || 0, 0, 1)
      }));
    } catch {}
  }

  function openDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME, { keyPath: "userId" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB tidak tersedia."));
    });
  }

  async function readLocalTrack(userId) {
    if (!userId) return null;
    const db = await openDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readonly");
        const request = tx.objectStore(STORE_NAME).get(userId);
        request.onsuccess = () => resolve(request.result || null);
        request.onerror = () => reject(request.error || new Error("Musik lokal tidak dapat dibaca."));
      });
    } finally {
      db.close();
    }
  }

  async function writeLocalTrack(userId, file) {
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).put({
          userId,
          blob: file,
          name: String(file.name || "Musik lokal"),
          type: String(file.type || "audio/mpeg"),
          size: Number(file.size || 0),
          updatedAt: new Date().toISOString()
        });
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error("Musik lokal gagal disimpan."));
        tx.onabort = () => reject(tx.error || new Error("Penyimpanan musik lokal dibatalkan."));
      });
    } finally {
      db.close();
    }
  }

  async function deleteLocalTrack(userId) {
    if (!userId) return;
    const db = await openDb();
    try {
      await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, "readwrite");
        tx.objectStore(STORE_NAME).delete(userId);
        tx.oncomplete = resolve;
        tx.onerror = () => reject(tx.error || new Error("Musik lokal gagal dihapus."));
        tx.onabort = () => reject(tx.error || new Error("Penghapusan musik lokal dibatalkan."));
      });
    } finally {
      db.close();
    }
  }

  function revokeLocalObjectUrl() {
    if (!localObjectUrl) return;
    URL.revokeObjectURL(localObjectUrl);
    localObjectUrl = "";
  }

  function revokeSharedObjectUrl() {
    if (!sharedObjectUrl) return;
    URL.revokeObjectURL(sharedObjectUrl);
    sharedObjectUrl = "";
    sharedObjectMusicId = "";
  }

  function localTrackUrl() {
    if (!localTrack?.blob) return "";
    if (!localObjectUrl) localObjectUrl = URL.createObjectURL(localTrack.blob);
    return localObjectUrl;
  }

  function sharedItem(musicId) {
    return (sharedCatalog.items || []).find((item) => item?.active !== false && item.music_id === musicId) || null;
  }

  function globalDefaultDescriptor() {
    if (catalogState !== "READY") return null;
    const selected = sharedCatalog.global_default || {};
    if (selected.kind === "shared") {
      const item = sharedItem(selected.music_id);
      if (item) return { id: `shared:${item.music_id}`, name: item.title, musicId: item.music_id, shared: true };
    }
    return DEFAULT_TRACK;
  }

  function currentTrackDescriptor() {
    if (!currentUserId) return anonymousCatalogState === "READY" ? anonymousDefault : null;
    if (prefs.selectionExplicit && prefs.source === "local" && localTrack?.blob) {
      return { id: "local", name: localTrack.name || "Musik lokal", url: localTrackUrl() };
    }
    if (prefs.selectionExplicit && prefs.source.startsWith("shared:")) {
      const item = sharedItem(prefs.source.slice(7));
      if (item) return { id: prefs.source, name: item.title, musicId: item.music_id, shared: true };
    }
    if (prefs.selectionExplicit && prefs.source === "builtin:default") return DEFAULT_TRACK;
    return globalDefaultDescriptor();
  }

  async function loadSharedCatalog() {
    if (!currentUserId) return false;
    const account=currentUserId,serial=activationSerial;
    catalogState = "LOADING";
    try {
      const response = await window.ACMS_APP_BRIDGE?.requestAIMaintainer?.("/api/shared-music", { unlockToken: "" });
      if (!response?.ok) throw new Error("Katalog musik bersama tidak tersedia.");
      const data = await response.json();
      if(account!==currentUserId||serial!==activationSerial)return false;
      sharedCatalog = Object.freeze({
        items: Object.freeze(Array.isArray(data?.items) ? data.items.filter((item) => item?.active !== false) : []),
        global_default: Object.freeze(data?.global_default || { kind: "builtin", music_id: "default", title: DEFAULT_TRACK.name })
      });
      catalogState = "READY";
      if (prefs.selectionExplicit && prefs.source.startsWith("shared:") && !sharedItem(prefs.source.slice(7))) {
        prefs.source = "global";
        prefs.selectionExplicit = false;
        savePrefs();
        notify("Pilihan musik bersama sudah tidak tersedia; preferensi kembali mengikuti default global.", "info", 5500);
      }
      return true;
    } catch {
      if(account!==currentUserId||serial!==activationSerial)return false;
      sharedCatalog = Object.freeze({items:Object.freeze([]),global_default:null});
      catalogState = "ERROR";
      return false;
    }
  }

  function versionedAuthStreamPath(path, revision) {
    const raw=String(path||"").trim();
    if(!raw)return "";
    try{
      const url=new URL(raw,window.location.origin);
      url.searchParams.set("acms_default_rev",String(revision||"unknown").slice(0,80));
      return `${url.pathname}${url.search}`;
    }catch{return raw;}
  }

  async function loadAnonymousAuthDefault({ force = false } = {}) {
    if (anonymousLoadPromise) return anonymousLoadPromise;
    if (!force && anonymousCatalogState === "READY" && Date.now() - anonymousLastLoadedAt < ANONYMOUS_DEFAULT_REFRESH_MS) return true;
    anonymousCatalogState = "LOADING";
    anonymousLoadPromise = (async () => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 8_000);
      try {
        const response = await fetch("/api/auth-music/default", { method:"GET", cache:"no-store", credentials:"same-origin", referrerPolicy:"no-referrer", signal:controller.signal, headers:{Accept:"application/json"} });
        const data = await response.json().catch(() => null);
        const selected = data?.global_default;
        if (!response.ok || !data?.ok || selected?.state !== "READY" || !selected?.stream_path) throw new Error("Default musik auth tidak tersedia.");
        const revision=String(selected.revision||selected.updated_at||selected.kind||"default").slice(0,80);
        anonymousDefaultRevision=revision;
        anonymousDefault = Object.freeze({ id:`auth-global:${revision}`, name:String(selected.title||"Musik default ACMS").slice(0,120), url:versionedAuthStreamPath(selected.stream_path,revision), revision, publicStream:true });
        anonymousCatalogState = "READY";
        anonymousLastLoadedAt = Date.now();
        return true;
      } catch {
        anonymousDefault = null;
        anonymousDefaultRevision = "";
        anonymousCatalogState = "ERROR";
        anonymousLastLoadedAt = Date.now();
        return false;
      } finally {
        clearTimeout(timer);
        anonymousLoadPromise = null;
      }
    })();
    return anonymousLoadPromise;
  }

  async function sharedTrackUrl(descriptor,serial) {
    if (sharedObjectUrl && sharedObjectMusicId === descriptor.musicId) return sharedObjectUrl;
    revokeSharedObjectUrl();
    const cacheKey=currentUserId+':'+descriptor.musicId;
    let blob=audioBlobs.get(cacheKey);
    if(!blob){
      const controller=new AbortController();sourceController=controller;
      const timer=setTimeout(()=>controller.abort(),20000);
      try{
        const response = await window.ACMS_APP_BRIDGE?.requestAIMaintainer?.(`/api/shared-music/file?music_id=${encodeURIComponent(descriptor.musicId)}`, { unlockToken: "",signal:controller.signal });
        if (!response?.ok) throw new Error("File musik bersama tidak tersedia.");
        if(serial!==playbackSerial||controller.signal.aborted){await response.body?.cancel();throw new DOMException('Selection changed','AbortError');}
        if(response.body&&typeof HTMLMediaElement!=='undefined'&&audio instanceof HTMLMediaElement&&globalThis.MediaSource?.isTypeSupported?.('audio/mpeg')&&/^audio\/(?:mpeg|mp3)(?:;|$)/i.test(response.headers.get('Content-Type')||'')){
          clearTimeout(timer);return await progressiveTrack(response,descriptor,controller,serial);
        }
        blob=await response.blob();
        if(serial!==playbackSerial||controller.signal.aborted)throw new DOMException("Selection changed","AbortError");
        if(blob.size<=5*1024*1024){audioBlobs.set(cacheKey,blob);while(audioBlobs.size>2)audioBlobs.delete(audioBlobs.keys().next().value);}
      }finally{clearTimeout(timer);if(!controller.progressive&&sourceController===controller)sourceController=null;}
    }
    if(serial!==playbackSerial)throw new DOMException("Selection changed","AbortError");
    sharedObjectUrl = URL.createObjectURL(blob);
    sharedObjectMusicId = descriptor.musicId;
    return sharedObjectUrl;
  }

  function setStatus(message) {
    const status = el("musicPlaybackStatus");
    if (status) status.textContent = message;
  }

  function render() {
    window.dispatchEvent(new CustomEvent("acms:music-state"));
    const badge = el("musicStatusBadge");
    const toggle = el("musicEnabledToggle");
    const source = el("musicSourceSelect");
    const volume = el("musicVolume");
    const volumeValue = el("musicVolumeValue");
    const trackName = el("musicCurrentTrack");
    const remove = el("removeLocalMusicButton");

    if (badge) {
      badge.textContent = prefs.enabled ? "Aktif" : "Nonaktif";
      badge.classList.toggle("good", prefs.enabled);
      badge.classList.toggle("neutral", !prefs.enabled);
    }
    if (toggle) toggle.checked = Boolean(prefs.enabled);
    if (source) {
      const globalTitle = catalogState === "READY" ? (sharedCatalog.global_default?.title || DEFAULT_TRACK.name) : "menunggu katalog";
      const options = [
        new Option(`Ikuti default global — ${globalTitle}`, "global"),
        new Option(`Bawaan — ${DEFAULT_TRACK.name}`, "builtin:default"),
        ...(sharedCatalog.items || []).map((item) => new Option(`Bersama — ${item.title}`, `shared:${item.music_id}`)),
        new Option(localTrack ? `Lokal — ${localTrack.name || "Musik lokal"}` : "Lokal — belum diunggah", "local")
      ];
      options.at(-1).disabled = !localTrack;
      source.replaceChildren(...options);
      const requested = prefs.selectionExplicit ? prefs.source : "global";
      source.value = Array.from(source.options).some((option) => option.value === requested) ? requested : "global";
    }
    if (volume) volume.value = String(Math.round(clamp(prefs.volume, 0, 1) * 100));
    if (volumeValue) volumeValue.textContent = `${Math.round(clamp(prefs.volume, 0, 1) * 100)}%`;
    const descriptor = currentTrackDescriptor();
    if (trackName) trackName.textContent = descriptor?.name || (catalogState === "ERROR" ? "Default global belum tersedia" : "Menunggu default global");
    if (remove) remove.disabled = !localTrack;
  }

  function disarmGestureResume() {
    if (!gestureHandlersArmed) return;
    gestureHandlersArmed = false;
    window.removeEventListener("pointerdown", onFirstGesture, true);
    window.removeEventListener("keydown", onFirstGesture, true);
  }

  function armGestureResume() {
    if(pausedByUser)return;
    const enabled = currentUserId ? prefs.enabled : true;
    if (gestureHandlersArmed || !enabled || !currentTrackDescriptor()) return;
    gestureHandlersArmed = true;
    window.addEventListener("pointerdown", onFirstGesture, { capture: true, passive: true });
    window.addEventListener("keydown", onFirstGesture, true);
  }

  async function onFirstGesture(event) {
    if(event?.target?.closest?.('.portal-music-panel,#musicEnabledToggle,#musicSourceSelect,#musicVolume')){disarmGestureResume();return;}
    const enabled = currentUserId ? prefs.enabled : true;
    if (!enabled || !currentTrackDescriptor()) {
      disarmGestureResume();
      return;
    }
    try {
      await applyPlayback({ userGesture: true });
      disarmGestureResume();
      const descriptor=currentTrackDescriptor();
      if(descriptor)setStatus(`Memutar ${descriptor.name}.`);
    } catch {
      setStatus("Musik aktif, tetapi browser masih menunggu interaksi untuk memulai audio.");
    }
  }

  async function applyPlayback({ userGesture = false } = {}) {
    cancelSource();
    const serial=++playbackSerial;audio.loop=!currentUserId;playbackError="";if(audio.error)currentResolvedSource="";
    audio.volume = clamp(Number(prefs.volume) || 0, 0, 1);
    if(!featureAllowed()){audio.pause();disarmGestureResume();setStatus("Musik dinonaktifkan sementara oleh System Maintainer.");render();return;}
    const enabled = currentUserId ? prefs.enabled : true;
    if (!enabled) {
      audio.pause();
      disarmGestureResume();
      setStatus("Musik dinonaktifkan.");
      render();
      return;
    }
    if(pausedByUser){audio.pause();disarmGestureResume();render();return;}

    let descriptor = currentTrackDescriptor();
    if (!descriptor) {
      audio.pause();
      disarmGestureResume();
      currentResolvedSource = "";
      setStatus(currentUserId
        ? (catalogState === "ERROR" ? "Default global belum dapat dimuat; ACMS tetap hening dan akan mencoba lagi." : "Menunggu default global sebelum memulai musik.")
        : (anonymousCatalogState === "ERROR" ? "Musik halaman login belum tersedia; ACMS tetap hening." : "Menunggu default musik halaman login."));
      render();
      return;
    }
    if (descriptor.shared) {
      if(!sharedObjectUrl||sharedObjectMusicId!==descriptor.musicId){audio.pause();loadingTrack=true;setStatus(`Memuat ${descriptor.name}…`);render();}
      try {
        descriptor = { ...descriptor, url: await sharedTrackUrl(descriptor,serial) };
      } catch {
        if(serial!==playbackSerial)return;
        revokeSharedObjectUrl();
        audio.pause();currentResolvedSource="";playbackError="SOURCE_UNAVAILABLE";
        setStatus("Musik bersama belum dapat dibaca; ACMS tetap hening agar tidak memutar default lama.");
        render();
        return;
      } finally {
        if(serial===playbackSerial){loadingTrack=false;render();}
      }
    } else if (!descriptor.publicStream) {
      revokeSharedObjectUrl();
    }
    if(serial!==playbackSerial)return;
    if (currentResolvedSource !== descriptor.url) {
      const wasPlaying = !audio.paused;
      audio.pause();
      audio.src = descriptor.url;
      audio.load();
      currentResolvedSource = descriptor.url;
      if (wasPlaying) setStatus(`Mengganti ke ${descriptor.name}…`);
    }

    render();
    try {
      await audio.play();
      if(serial!==playbackSerial)return;
      disarmGestureResume();
      setStatus(`Memutar ${descriptor.name}.`);
    } catch (error) {
      if(serial!==playbackSerial)return;
      if (error?.name === "NotAllowedError" || !userGesture) {
        armGestureResume();
        setStatus("Musik aktif — akan mulai pada sentuhan/interaksi pertama di ACMS.");
        return;
      }
      playbackError="PLAYBACK_FAILED";render();setStatus("Audio belum dapat diputar. Coba nonaktifkan lalu aktifkan Musik.");
    }
  }

  async function activateUser(userId) {
    const next = String(userId || "").trim();
    if (!next) return activateAnonymousAuthMusic();
    if (next === currentUserId) {
      if (catalogState === "LOADING" || catalogState === "UNRESOLVED") return;
      if (catalogState === "ERROR") {await loadSharedCatalog();await applyPlayback();}
      else render();
      return;
    }
    const serial = ++activationSerial;
    pausedByUser=false;
    cancelSource();clearAudioCache();
    ++playbackSerial;playHistory.length=0;
    audio.pause();
    revokeLocalObjectUrl();
    revokeSharedObjectUrl();
    currentResolvedSource = "";
    currentUserId = next;
    catalogState = "UNRESOLVED";
    prefs = loadPrefs(next);
    let loadedTrack = null;
    try {
      loadedTrack = await readLocalTrack(next);
    } catch {
      setStatus("IndexedDB musik lokal tidak tersedia pada perangkat ini.");
    }
    if (serial !== activationSerial || currentUserId !== next) return;
    localTrack = loadedTrack;
    if (prefs.source === "local" && !localTrack) {
      prefs.source = "global";
      prefs.selectionExplicit = false;
      savePrefs();
    }
    await loadSharedCatalog();
    if (serial !== activationSerial || currentUserId !== next) return;
    render();
    await applyPlayback();
  }

  async function activateAnonymousAuthMusic() {
    cancelSource();clearAudioCache();
    pausedByUser=false;
    const serial=++activationSerial;
    ++playbackSerial;playHistory.length=0;
    audio.pause();
    disarmGestureResume();
    try{audio.removeAttribute("src");audio.load();}catch{}
    revokeLocalObjectUrl();
    revokeSharedObjectUrl();
    currentResolvedSource = "";
    currentUserId = "";
    localTrack = null;
    sharedCatalog = Object.freeze({items:Object.freeze([]),global_default:null});
    catalogState = "UNRESOLVED";
    prefs = { ...DEFAULT_PREFS };
    anonymousDefault = null;
    anonymousDefaultRevision = "";
    anonymousCatalogState = "UNRESOLVED";
    render();
    await loadAnonymousAuthDefault({ force:true });
    if (serial !== activationSerial || currentUserId) return;
    if (anonymousCatalogState === "READY" && currentTrackDescriptor()) {
      setStatus("Musik default terbaru siap dan akan dimulai setelah interaksi pertama.");
      armGestureResume();
      render();
      return;
    }
    await applyPlayback();
  }

  function deactivateUser() {
    void activateAnonymousAuthMusic();
  }

  async function handleUpload(file) {
    if (!currentUserId) {
      notify("Login diperlukan untuk menyimpan musik lokal pada perangkat ini.", "warning");
      return;
    }
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      notify("Ukuran musik lokal maksimal 5 MB.", "warning", 5500);
      return;
    }
    const looksAudio = String(file.type || "").startsWith("audio/") || /\.(mp3|m4a|aac|wav|ogg|opus|webm)$/i.test(file.name || "");
    if (!looksAudio) {
      notify("Pilih file audio yang didukung browser.", "warning", 5500);
      return;
    }
    try {
      await writeLocalTrack(currentUserId, file);
      revokeLocalObjectUrl();
      localTrack = await readLocalTrack(currentUserId);
      prefs.source = "local";
      prefs.selectionExplicit = true;
      savePrefs();
      render();
      await applyPlayback({ userGesture: true });
      notify("Musik lokal disimpan di perangkat ini dan dipilih sebagai musik aktif.", "success", 5500);
    } catch {
      notify("Musik lokal gagal disimpan di IndexedDB perangkat ini.", "error", 6000);
    }
  }

  function publicState() {
    const descriptor=currentTrackDescriptor();
    return Object.freeze({
      enabled: Boolean(prefs.enabled),
      pausedByUser,
      loadingTrack,
      source: prefs.source,
      selectionExplicit: Boolean(prefs.selectionExplicit),
      volume: prefs.volume,
      currentTrack: descriptor?.name || null,
      hasLocalTrack: Boolean(localTrack),
      sharedTrackCount: (sharedCatalog.items || []).length,
      globalDefault: sharedCatalog.global_default,
      maxUploadBytes: MAX_FILE_BYTES,
      playbackError:audio.error?"MEDIA_UNAVAILABLE":playbackError,featureAllowed:featureAllowed(),
      autoNext:prefs.autoNext!==false,repeatMode:prefs.repeatMode||"all",
      playlist:playlist(),selectedTrackId:descriptor?.id==="default"?"builtin:default":descriptor?.id||null,
      authenticated: Boolean(currentUserId),
      playing: Boolean(currentUserId && prefs.enabled && !audio.paused),
      waitingForGesture: Boolean(gestureHandlersArmed),
      catalogState,
      anonymousCatalogState,
      anonymousDefaultRevision
    });
  }

  async function setEnabled(enabled, { userGesture = false } = {}) {
    if(!featureAllowed()){const error=new Error("Musik sedang dibatasi oleh System Maintainer.");error.code="FEATURE_UNAVAILABLE";throw error;}
    if (!currentUserId) {
      const error = new Error("Login diperlukan untuk mengatur musik.");
      error.code = "AUTH_REQUIRED";
      throw error;
    }
    prefs.enabled = Boolean(enabled);
    pausedByUser=false;
    savePrefs();
    render();
    await applyPlayback({ userGesture: Boolean(userGesture) });
    return publicState();
  }

  function bindUi() {
    const toggle = el("musicEnabledToggle");
    const source = el("musicSourceSelect");
    const volume = el("musicVolume");
    const fileInput = el("localMusicFile");
    const remove = el("removeLocalMusicButton");

    toggle?.addEventListener("change", async () => {
      prefs.enabled = Boolean(toggle.checked);
      savePrefs();
      render();
      await applyPlayback({ userGesture: true });
    });

    source?.addEventListener("change", async () => {
      const selected = String(source.value || "global");
      const validShared = selected.startsWith("shared:") && Boolean(sharedItem(selected.slice(7)));
      prefs.source = selected === "local" && localTrack
        ? "local"
        : validShared || selected === "builtin:default"
          ? selected
          : "global";
      prefs.selectionExplicit = prefs.source !== "global";
      savePrefs();
      currentResolvedSource = "";
      render();
      await applyPlayback({ userGesture: true });
    });

    volume?.addEventListener("input", () => {
      prefs.volume = clamp(Number(volume.value) / 100, 0, 1);
      audio.volume = prefs.volume;
      savePrefs();
      render();
    });

    fileInput?.addEventListener("change", async () => {
      const file = fileInput.files?.[0] || null;
      await handleUpload(file);
      fileInput.value = "";
    });

    remove?.addEventListener("click", async () => {
      if (!currentUserId || !localTrack) return;
      try {
        await deleteLocalTrack(currentUserId);
        revokeLocalObjectUrl();
        localTrack = null;
        if (prefs.source === "local") {
          prefs.source = "global";
          prefs.selectionExplicit = false;
        }
        savePrefs();
        currentResolvedSource = "";
        render();
        await applyPlayback({ userGesture: true });
        notify("Musik lokal dihapus dari perangkat ini. Musik default digunakan kembali.", "success", 5000);
      } catch {
        notify("Musik lokal gagal dihapus dari perangkat ini.", "error", 5500);
      }
    });

    render();
  }

  window.addEventListener("acms:account-feature-policy",()=>{applyPlayback().catch(()=>{});render();});

  window.addEventListener("acms:shared-music-catalog-change", async () => {
    cancelSource();++playbackSerial;audio.pause();clearAudioCache();revokeSharedObjectUrl();
    await loadSharedCatalog();
    currentResolvedSource = "";
    render();
    await applyPlayback();
  });

  window.addEventListener("acms:session-change", (event) => {
    if (event?.detail?.authenticated && event.detail.userId) activateUser(event.detail.userId).catch(() => {});
    else deactivateUser();
  });

  const refreshAnonymousMusicIfNeeded = async ({ force = false } = {}) => {
    if(currentUserId)return;
    if(!force && anonymousCatalogState === "READY" && Date.now() - anonymousLastLoadedAt < ANONYMOUS_DEFAULT_REFRESH_MS)return;
    const before=anonymousDefaultRevision;
    await loadAnonymousAuthDefault({ force:true });
    if(currentUserId)return;
    if(anonymousCatalogState!=="READY"){audio.pause();currentResolvedSource="";render();return;}
    if(before!==anonymousDefaultRevision)currentResolvedSource="";
    render();
    await applyPlayback();
  };

  const retryUnresolvedMusic = () => {
    if (currentUserId && catalogState === "ERROR") activateUser(currentUserId).catch(() => {});
    else if (!currentUserId) refreshAnonymousMusicIfNeeded({force:anonymousCatalogState === "ERROR"}).catch(() => {});
  };
  window.addEventListener("online", retryUnresolvedMusic);
  window.addEventListener("focus", retryUnresolvedMusic);
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!currentUserId)refreshAnonymousMusicIfNeeded().catch(()=>{});});


  window.addEventListener("beforeunload", () => {
    cancelSource();clearAudioCache();
    audio.pause();
    revokeLocalObjectUrl();
    revokeSharedObjectUrl();
  });

  bindUi();
  setTimeout(() => {
    const userId = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "";
    if (userId) activateUser(userId).catch(() => {});
    else activateAnonymousAuthMusic().catch(() => {});
  }, 0);

  function playlist(){return [{id:"builtin:default",title:DEFAULT_TRACK.name},...(sharedCatalog.items||[]).map(item=>({id:"shared:"+item.music_id,title:item.title})),...(localTrack?[{id:"local",title:localTrack.name||"Musik lokal"}]:[])];}
  async function selectTrack(id,{history=true}={}){
    if(!currentUserId||!featureAllowed())throw Error("AUTH_OR_FEATURE_REQUIRED");
    if(id!=='global'&&!playlist().some(item=>item.id===id))throw Error("TRACK_NOT_AVAILABLE");
    if(history){const old=currentTrackDescriptor()?.id;if(old)playHistory.push(old==="default"?"builtin:default":old);if(playHistory.length>100)playHistory.shift();}
    prefs.source=id;prefs.selectionExplicit=id!=='global';prefs.enabled=true;pausedByUser=false;savePrefs();currentResolvedSource="";await applyPlayback({userGesture:true});render();return publicState();
  }
  async function togglePlayback(){
    if(!currentUserId||!featureAllowed())throw Error('AUTH_OR_FEATURE_REQUIRED');
    if(loadingTrack||!audio.paused){++playbackSerial;pausedByUser=true;cancelSource();audio.pause();disarmGestureResume();render();return publicState();}
    pausedByUser=false;prefs.enabled=true;savePrefs();await applyPlayback({userGesture:true});return publicState();
  }
  async function nextTrack(){const items=playlist(),current=currentTrackDescriptor()?.id,index=items.findIndex(item=>item.id===(current==="default"?"builtin:default":current));let next=(index+1)%items.length;if(prefs.repeatMode==="shuffle"&&items.length>1){const choices=items.map((_,i)=>i).filter(i=>i!==index);next=choices[Math.floor(Math.random()*choices.length)];}return selectTrack(items[next].id);}
  async function previousTrack(){if(audio.currentTime>3){audio.currentTime=0;await applyPlayback({userGesture:true});return publicState();}const id=playHistory.pop();if(id&&playlist().some(item=>item.id===id))return selectTrack(id,{history:false});const items=playlist(),current=currentTrackDescriptor()?.id,index=items.findIndex(item=>item.id===(current==="default"?"builtin:default":current));return selectTrack(items[(index-1+items.length)%items.length].id,{history:false});}
  function configure(settings){if(!currentUserId||!featureAllowed())throw Error("AUTH_OR_FEATURE_REQUIRED");if(typeof settings.autoNext==="boolean")prefs.autoNext=settings.autoNext;if(["all","one","shuffle"].includes(settings.repeatMode))prefs.repeatMode=settings.repeatMode;savePrefs();render();return publicState();}
  function setVolume(value){if(!currentUserId||!featureAllowed())return;const number=Number(value);if(!Number.isFinite(number))return;prefs.volume=clamp(number,0,1);audio.volume=prefs.volume;savePrefs();render();}
  audio.addEventListener("ended",()=>{if(!currentUserId||!prefs.enabled||pausedByUser||prefs.autoNext===false){render();return;}if(prefs.repeatMode==="one"){audio.currentTime=0;void applyPlayback({userGesture:false});}else void nextTrack().catch(()=>setStatus("Musik berikutnya belum tersedia."));});
  for(const event of ["play","pause","error"])audio.addEventListener(event,render);
  window.ACMS_MUSIC = Object.freeze({
    selectTrack,next:nextTrack,previous:previousTrack,configure,setVolume,togglePlayback,
    getState: publicState,
    setEnabled
  });
})();
