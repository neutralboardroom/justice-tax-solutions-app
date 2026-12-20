'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
for(const es of [false,true]){
 const l=(en,sp)=>es?sp:en, prefix=es?'/es':'',home='https://justicetaxsolutions.com';
 const page=`<!doctype html>
<html lang="${l('en','es')}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${l('Ask a tax question and plan next steps','Preguntas y planificación tributaria')} | Justice Tax Solutions</title>
<meta name="description" content="${l('Choose a tax topic, collect the right records and create a private checklist. No account or upload required.','Elija un tema y prepare una lista privada de documentos y tareas. Sin cuenta ni carga de archivos.')}">
<link rel="canonical" href="${home}${prefix}/plan.html">
<link rel="alternate" hreflang="en" href="${home}/plan.html"><link rel="alternate" hreflang="es" href="${home}/es/plan.html">
<link rel="alternate" hreflang="x-default" href="${home}/plan.html">
<link rel="icon" href="/favicon.svg"><link rel="icon" href="/favicon-32.png" sizes="32x32"><link rel="apple-touch-icon" href="/apple-touch-icon.png"><link rel="manifest" href="/site.webmanifest">
<link rel="stylesheet" href="/chat.css"><link rel="stylesheet" href="/planning.css"><script defer src="/chat-history.js"></script><script defer src="/chat.js"></script><script defer src="/tool-catalog.js"></script><script defer src="/planning.js"></script>
</head><body data-public-page="true"><a class="skip" href="#main">${l('Skip to content','Saltar al contenido')}</a>
<header><div class="wrap bar"><a class="brand" href="${prefix}/"><img src="/brand-mark.svg" width="43" height="43" alt=""><span>Justice Tax<small>Solutions</small></span></a>
<nav aria-label="${l('Resources','Recursos')}"><a href="${prefix}/tax-help-tool-finder.html">${l('All 35 tools','35 herramientas')}</a><a href="#forms">${l('IRS forms','Formularios')}</a><a class="humanlink" href="#professional-help">${l('Work with a person','Ayuda personal')}</a><a class="price-link" href="/pricing.html">${l('Pricing','Precios')}</a></nav>
<a id="language" lang="${l('es','en')}" href="${l('/es/plan.html','/plan.html')}">${l('Español','English')}</a></div></header>
<main id="main"><div class="wrap">
<div id="access" hidden role="status"></div><div id="start"></div><div id="tax-chat"><h1>${l('How can we help with your taxes?','¿Cómo podemos ayudarle con sus impuestos?')}</h1></div>
<details class="professional" id="prior-review">
<summary>${l('Already filed? Check a past return','¿Ya presentó su declaración? Revísela aquí')}</summary>
<p>${l('For personal and business returns, including U.S. returns filed from abroad. Use one tax year at a time. Keep your documents private. These selections stay on this page and cannot determine whether to amend.','Para declaraciones personales y de negocios, incluidas las de EE. UU. presentadas desde el extranjero. Revise un año a la vez. Mantenga sus documentos en privado. Las selecciones quedan en esta página y no determinan si debe enmendar.')}</p>
<fieldset><legend>${l('What changed? Select all that apply.','¿Qué cambió? Marque todas las opciones pertinentes.')}</legend>
<label><input type="checkbox" id="prior-correction" autocomplete="off"> ${l('I received a corrected document','Recibí un documento corregido')}</label>
<label><input type="checkbox" id="prior-missing" autocomplete="off"> ${l('Something may be missing or counted twice','Algo podría faltar o estar duplicado')}</label>
<label><input type="checkbox" id="prior-notice" autocomplete="off"> ${l('I received a tax notice','Recibí un aviso de impuestos')}</label></fieldset>
<div aria-live="polite" id="prior-next"></div>
<div class="utility"><button id="prior-open">${l('Open my review checklist','Abrir mi lista de revisión')}</button>
<a href="#professional-help" id="prior-human">${l('Discuss with a professional','Consultar con un profesional')}</a>
<button id="prior-clear">${l('Clear selections','Borrar selecciones')}</button></div></details>
<section class="professional" id="professional-help">
<div class="pro-intro"><div><span class="label">${l('Professional tax help','Ayuda profesional')}</span>
<h2>${l('Prefer to work with a person?','¿Prefiere trabajar con una persona?')}</h2>
<p>${l('Start with full service or add a review later. You can skip AI entirely.','Elija el servicio completo o añada una revisión después. Puede omitir la IA.')}</p></div>
<button id="show-services" aria-controls="choices" aria-expanded="false">${l('See options','Ver opciones')} <span aria-hidden="true">→</span></button></div>
<div id="choices" hidden><div class="pro-grid">
<fieldset><legend>${l('How much help?','¿Cuánta ayuda?')}</legend>
<label><input type="radio" name="scope" value="full" checked><span><strong>${l('Full service','Servicio completo')}</strong>${l('Have an accountant handle the tax work from the beginning.','Un contador se encarga del trabajo desde el principio.')}</span></label>
<label><input type="radio" name="scope" value="review"><span><strong>${l('Add a professional review','Añadir revisión profesional')}</strong>${l('Bring work you have already started and discuss specific questions.','Lleve el trabajo que ha comenzado y sus dudas.')}</span></label></fieldset>
<fieldset><legend>${l('Where would you like to meet?','¿Dónde desea reunirse?')}</legend>
<label><input type="radio" name="meeting" value="online" checked><span><strong>${l('Online','En línea')}</strong>${l('Meet remotely by video.','Por videollamada.')}</span></label>
<label><input type="radio" name="meeting" value="office"><span><strong>${l('New York City office','Oficina en Nueva York')}</strong>${l('Meet in person. Confirm the address before traveling.','Confirme la dirección antes de ir.')}</span></label></fieldset></div>
<p id="booking-note" role="status"></p><div class="utility">
<a id="book" target="_blank" rel="noopener noreferrer" hidden>${l('Check appointment times ↗','Ver horarios ↗')}</a>
<button id="save-preferences">${l('Download my preferences','Descargar mis preferencias')}</button>
<a href="/tax-professional-consultation-organizer.html" target="_blank" rel="noopener">${l('Prepare for a meeting','Preparar una reunión (EN)')}</a>
<a href="/professional-directory.html" target="_blank" rel="noopener">${l('Professional directory','Directorio (EN)')}</a></div>
<p>${l('Confirm the scope and fees with the firm before engaging it. Your chat and files stay separate from scheduling.','Confirme el alcance y las tarifas antes de contratar. La cita no incluye su chat ni sus archivos.')}</p></div></section>
<div id="account-links" class="utility" hidden></div><section class="hero"><div><span class="label">${l('Free planning guide','Guía gratuita')}</span>
<h2>${l('Prefer a checklist?','¿Prefiere una lista?')}</h2>
<p>${l('Choose a topic to get a checklist and tools you can use right away. No sign-in or upload needed.','Elija un tema para ver una lista de tareas y herramientas. No necesita iniciar sesión ni subir archivos.')}</p></div>
<aside><span class="label">${l('Your privacy','Su privacidad')}</span><h2>${l('Keep your documents with you.','Conserve sus documentos.')}</h2><p>${l('Choose from the options below. We never ask for a name, tax ID or dollar amount here.','Elija entre las opciones. Aquí no se piden nombres, números de identificación ni importes.')}</p></aside></section>
<noscript><p>${l('Enable JavaScript for the interactive checklist or browse these resources.','Active JavaScript para la lista interactiva o consulte estos recursos.')}</p><a href="/taxpayer-action-center.html">Taxpayer Action Center</a> · <a href="https://www.irs.gov/forms-instructions">IRS</a></noscript>
<section id="topics" aria-label="${l('Tax topics','Temas')}" class="topics"></section>
<section id="plan" tabindex="-1" hidden></section>
<div class="utility"><button id="resume" hidden>Resume</button><a href="${prefix}/tax-help-tool-finder.html">${l('Browse all 35 tools','Ver las 35 herramientas')} →</a><a href="/taxpayer-action-center.html">${l('Taxpayer Action Center','Centro de acción (EN)')} →</a></div>
<div class="services"><details><summary>${l('Returns, pricing and professional help','Declaraciones, precios y ayuda profesional')}</summary>
<a href="/file-personal-tax-return.html">${l('Personal taxes','Impuestos personales')}</a><a href="/small-business-tax-help.html">${l('Business taxes','Impuestos de negocios')}</a>
<a href="/review-past-returns.html">${l('Review a past return','Revisar una declaración anterior')}</a>
<a href="/pricing.html">${l('Pricing','Precios')}</a><a href="#professional-help">${l('Human help without AI','Ayuda humana sin IA')}</a>
<a href="/tax-professionals.html">${l('For tax professionals','Para profesionales')}</a></details>
<details><summary>${l('Organize supporting evidence','Organizar comprobantes')}</summary>
<a href="/tax-filing-payment-proof-organizer.html">${l('Filing and payment records','Comprobantes de pago')}</a>
<a href="${prefix}/tax-action-file-builder.html">${l('Create an action file','Crear un archivo de acción')}</a>
<a href="/tax-professional-consultation-organizer.html">${l('Prepare for a consultation','Preparar una consulta')}</a></details></div>
<section id="forms"><span class="label">${l('Reference library','Biblioteca')}</span>
<h2>${l('Find an IRS form or instruction','Busque un formulario o instructivo del IRS')}</h2>
<p>${l('Search 65 archived references. Check the year and revision on IRS.gov before using a form.','Consulte 65 referencias archivadas. Verifique el año y la revisión en IRS.gov antes de usar un formulario.')}</p>
<div class="filters"><label>${l('Number or topic','Número o tema')}<input type="search" maxlength="60" id="query" placeholder="1040, 9465, 2848" autocomplete="off" spellcheck="false"></label>
<label>${l('Document','Documento')}<select id="kind"><option value="">${l('All documents','Todos')}</option><option value="form">${l('Forms','Formularios')}</option><option value="instructions">${l('Instructions','Instrucciones')}</option></select></label>
<label>${l('Language','Idioma')}<select id="lang"><option value="">${l('Both languages','Ambos idiomas')}</option><option value="en">English</option><option value="es">Español</option></select></label>
<button id="reset">${l('Clear filters','Borrar filtros')}</button></div>
<div class="utility"><span id="count" role="status"></span><a href="https://www.irs.gov/forms-instructions" rel="noreferrer">${l('Current IRS forms','Formularios del IRS')} ↗</a><a href="https://www.irs.gov/forms-pubs/prior-year" rel="noreferrer">${l('Prior years','Años anteriores')} ↗</a></div>
<div id="documents"></div><button id="more" hidden>${l('Show more','Ver más')}</button></section>
</div></main><footer><div class="wrap"><strong>Justice Tax Solutions</strong><p>${l('Independent educational tools. This checklist does not file a return, make a payment, calculate deadlines or determine eligibility.','Herramientas educativas independientes. Esta lista no presenta declaraciones, realiza pagos, calcula plazos ni determina elegibilidad.')}</p>
<a href="${l('/community-help.html','/es/ayuda-comunitaria.html')}">${l('Community help','Ayuda comunitaria')}</a> · <a href="/contact.html">${l('Contact','Contacto')}</a> · <a href="/faq.html">${l('FAQ','Preguntas')}</a> · <a href="/privacy.html">${l('Privacy','Privacidad')}</a> · <a href="/security.html">${l("Security","Seguridad")}</a> · <a href="/disclaimer.html">${l("Disclaimer","Aviso legal")}</a> · <a href="/terms.html">${l('Terms','Términos')}</a> · <a href="${prefix}/">${l('Home','Inicio')}</a></div></footer></body></html>\n`;
 const file='public'+prefix+'/plan.html';
 if(process.argv.includes('--check'))assert.equal(fs.readFileSync(file,'utf8'),page);else fs.writeFileSync(file,page);
}
