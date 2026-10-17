import {verifyRuntime} from "./pdfjs-runtime-config.mjs";
console.log("PDF.js release guard:",await verifyRuntime());
