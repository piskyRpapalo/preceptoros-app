// Service worker · Solo cachea el armazón, jamás una respuesta de la memoria.
//
// Cachear /api/* haría que la interfaz enseñara recuerdos viejos como si
// fueran los de ahora, y que un contador de la frontera sobreviviera al texto
// que lo produjo. Un número correcto en el momento equivocado es un número
// falso, así que aquí solo entra lo que no cambia.
// La version del nombre no es decoracion. Se cachea "/" por el armazon, y "/"
// cambio de app.html a dashboard.html: sin subir esta version, el navegador
// siguio sirviendo la cara vieja aunque el servidor ya devolvia la nueva.
// Medido en un telefono el 2026-08-22 -- se veia la interfaz anterior y el
// servidor decia la verdad. **Al tocar cualquier fichero de esta lista, se
// sube el numero.** Es lo unico que hace que una actualizacion llegue.
// v46 (2026-09-04): las cuatro capas, el tema del sistema y el ancla del
// teclado tocaron dashboard.html, .css y .js -- los tres estan en la lista de
// abajo. Se subio despues de que el telefono lo demostrara: la prueba del
// Doogee devolvio la cara vieja --campo con el rotulo retirado y el hueco de
// conversacion sin la linea de bienvenida-- mientras el servidor ya servia la
// nueva. Es exactamente el fallo que el parrafo de arriba describe, cometido
// por quien lo acababa de leer. La marca `?v=` de las hojas no lo cubre: el
// que se sirve de la cache es `/dashboard.html`, que no lleva marca, y es el
// que arrastra a los demas.
// v94 (2026-10-03): la consola soberana toca dashboard.html y trae dos piezas
// nuevas, consola.css y consola.js, que entran en la lista con su `?v=`.
// v95 (2026-10-04): la consola suma la sugerencia del tier 1 y los canales;
// consola.js y consola.css suben a ?v=2.
// v96 (2026-10-04): niebla del primer arranque y el cuerpo del nodo;
// consola.js y consola.css suben a ?v=3.
// v99 (2026-10-16): la app conserva sus zonas en una pestaña y precachea el catálogo.
// v100 (2026-10-16): la puerta y el documento servido requieren caché renovada.
// v101 (2026-10-16): elimina el identificador privado anterior y renueva el caché.
// v102 (2026-10-16): la pestaña única precachea su proyector de transición.
// v104: local radio sting follows the accessible zone announcement.
// v105: the node credential export adds an explicit, signature-checked route.
// v106: signed creation import is explicit and local to the rack.
// v107 (2026-10-24): "/" pasa a ser la cara nueva (chat + joystick, encargo Norte 5);
// entran sus tres pieles, su hoja, su guion y las nueve piezas de la lengua.
// v108 (2026-10-24): la cara camina el mapa vivo: entra face_world.js y
// cambian face.js, face.css y las tres pieles (tres distribuciones).
// v109 (2026-10-24): la terminal zombie trae su vagabundo y Atlantis las
// criaturas canon del Codex: entra bubble_bestiary.js.
// v110 (2026-10-24): una sola ventana fija sobre el mapa isométrico vivo:
// entran face_paint.js y cinco piezas del mapa de la web (proyección, cámara,
// zoom, niebla y ciudad).
// v111 (2026-10-24): el panel con categorías y el gusano canon, y el combate
// de ondas (combate_ticks, escuadrón, wave_render) en la cara.
// v112 (2026-10-24): fondo marino canon bajo el mapa y el cangrejo canon que
// crece y cambia de color: entran escena, sea-floor y las dos piezas del cangrejo.
// v113 (2026-10-24): el joystick y los iconos del mapa entran en el mapa, el
// panel sube bajo el mapa y el busto sale del mapa: entra face_hud.js.
// v114 (2026-10-24): altavoz y radio que leen la pantalla, la frase guía pasa a
// la voz, y el soldado espacial de la terminal zombie: entra face_hero.js.
// v115 (2026-10-24): vistas por iconos (mapa, batalla, perfil, info) con el
// chat siempre abajo; Army canon, gacha firmada y revelación: entran face_army,
// face_canon.css y seis piezas canon (icons, db, panel, ficha, revela, auth).
// v116 (2026-10-25): tutorial guiado (Neutral obligatorio, elección de nodo),
// huevos por ciclos, taller, batalla contra patrullas: entran face_eggs,
// face_workshop, face_tutorial, face_views.css y la pieza canon taller.js.
// v118 (2026-10-25): the pending node-registration flow adds its script.
// v120: local node identity and the explicit Aduana building declaration.
// v132 (2026-11-06): the Hexelion chat renders verified memory citations.
// v133 (2026-11-06): rutas profundas de la pestana unica y puerta canonica
// /app; app.js sube a ?v=7 y el armazon precachea la puerta /app.
// v134 (2026-11-07): chat first, icon panels, and the app's pixel-face toggle.
// v135 (2026-11-07): remove pixel-face control from the app header.
// v136 (2026-11-07): remove panel collapse control and chat helper copy;
// report the measured reply model in the header.
// v137 (2026-11-07): anchored conversation composer and verified Hexelion chat.
// v138 (2026-11-07): lazy OpenWorld panel and accessible model catalogue.
// v139 (2026-11-07): global composer, panel-tag routing, temporary local help.
// v140 (2026-11-07): puerta al Lab local, consultada al abrir su panel.
// v141 (2026-11-07): retire legacy face precache; root and install open the app trunk.
// v142 (2026-11-07): self-contained app shell refresh; fixed World panel, 80% type, fitted tabs, and opt-in storage setting.
// v143 (2026-11-07): the team in Harness (team.js), app.js v15 sends the active agent.
// v148 (2026-11-08): HITL moves from Command to Boundary, as a folded button (hitl.js v2).
// v149 (2026-11-08): old firmas block retired from Command (firmas.js deprecated); HITL reads live on open.
// v151 (2026-11-08): HITL rows show the vigía state (hitl.js v5, hitl.css v4).
// v152 (2026-11-08): HITL texts in the nine languages (app.js v16).
// v153 (2026-11-09): HITL precached (Boundary worked only online); install.js and the 454 KB preceptoros-up.png out of the precache (no served page loads them).
// v154 (proposed): Talk preserves the draft on a verified failure; state does not equate the old motor to Hexelion.
// v155 (proposed after APP-LIVE-01): installed cream manifest/nav chrome.
// v156 (APP-LIVE-04): drop deprecated signatures renderer from the active app shell.
// v157 (APP-LIVE-05): retain last independently verified model after an attempted reply fails.
// v158 (APP-LIVE-06): «found no exact quote» is said by name, in nine languages (app.js v18).
// v159 (app-energy-01): local energy observation in Settings, one no-store read.
// v160 (app-energy-01): English-only controls, metadata and source/read parity.
// v161 (app-energy-02): local sensor answers appear in Talk without model inference.
// v162 (app-en-freeze-01): active English-only language on profile failure.
// 2026-11-11: HITL rows say why a PR is not advancing and can ask Hexelion (hitl.js v6, hitl.css v5). The cache name
// stays v161: only two versioned URLs change, and this file changing is what makes installed apps fetch them.
// 2026-11-11: the install icons are the preceptor's face in dots; their addresses carry ?v=2 so no device keeps the
// painted one. The cache name stays v161 (two open PRs and two tests pin it); this file changing refreshes the list.
// 2026-11-11: 3DFabrik takes the public gate's tab (the gate moves to Settings); Lab and Notebook fold by category.
// app.js and app.css carry a new version; the cache name moves to v162 (pinned by tests).
// 2026-11-12: Notebook operativo (read-only agents, cycles, WBR/MBR) reconciled onto this shell: notebook.js enters
// the list, app.js and app.css carry a new version. The cache name stays v162 (pinned by tests).
// 2026-11-12 (app router piece 01): Talk shows the shared thread with explicit identities and @name addresses a rack
// preceptor. conversacion.js enters the list; insertor.js, app.js and app.css carry new versions; the cache moves to v163.
// 2026-11-12 (notebook receipts 03): Notebook reads command receipts (notebook.js v2). Cache v164.
// 2026-11-12 (common panel header): every panel opens with title, status and refresh; app.js v24, app.css v17. Cache v165.
// 2026-11-12 (meta-harness 01): Notebook and Lab say what happened to each request (notebook.js v3), the door's
// no-answer receipts have their own identity (conversacion.js v2). app.js v25, app.css v18. Cache v166.
// 2026-11-12 (lab bench reader): Lab and Notebook show LAB bench-repro-01-v1 runs re-checked by lab_bench.py
// (notebook.js v4, app.js v26). Cache v167.
// 2026-11-12 (settings groups): Settings folds into four groups (this device and privacy, voice and creations,
// node identity, public gate and tray). Only the shell changes. Cache v168.
// 2026-11-12 (cli thread): rack CLI agents ask Hexelion in their own «cli» thread; Harness shows them apart
// (notebook.js v5, app.js v27). Cache v169.
// 2026-11-12 (actions): «/…» in Talk is a Hexelion action through the native MCP; «?» lists the commands
// (notebook.js v6, app.js v28, app.css v19). Cache v170.
// 2026-11-12 (phrases): a few exact spoken sentences name the read-only actions; «?» says so. Only the shell. Cache v171.
// 2026-11-12 (notebook mirrors actions): receipts re-projected when the Notebook opens; rows say who acted and
// whether the fence refused it (notebook.js v7). Cache v172.
// 2026-11-13 (talk E2E): «?» lists three more read actions (signatures, Lab, preceptors). Only the shell. Cache v173.
// 2026-11-13 (install identity): the installed app is named PreceptorOS (name and short_name); Hexelion stays the
// brain inside Talk. The manifest is served cache-first, so only a new cache lets installs read it. Cache v174.
// 2026-11-13 (federated view): «?» lists /dispositivos and /modelos (LAB node receipts + private registry). Shell only. Cache v175.
// 2026-11-13 (focus after a turn): sending no longer drops focus to <body>; the waiting bubble is English
// (app.js v29). Cache v176.
// 2026-11-13 (evidence chip, visual-coherence commission): the thread shows its evidence state as a shape + word + colour
// (evidence_chip.js, conversacion.js v3, app.css v20). Cache v177.
// 2026-11-13 (per-tool receipts, autonomy parity, first slice): an action counts as done only when its tool's own proof is in
// the receipt; otherwise the Notebook says it is unverified (notebook.js v8). Cache v178.
// 2026-11-13 (Talk says what the Notebook says): the chat reply carries the turn projected from the thread and Talk's
// status line is its sentence (notebook.js v9 turnLine, app.js v30). Cache v179.
// 2026-11-13 (Acho class per turn): each turn says how it sounds, decided with its sentence; Talk and the Notebook carry
// it as data-acho; sound stays off (notebook.js v10, app.js v31). Cache v180.
// 2026-11-13 (delegated tasks): the Notebook paints the delegation journal's tasks as told by the app, read-only; until the
// journal is connected it says so (notebook.js v11). Cache v181.
// 2026-11-13 (turn sounds): Settings can turn on a short tone per answered request, off by default and kept in this
// browser only; the tone follows words already said (acho_sonido.js v1, app.js v32). Cache v182.
// 2026-11-13 (journal mirror contract): the Notebook says when claims without a known result block new tasks, and a run
// handed twice is not believed (notebook.js v12). Cache v183.
// 2026-11-13 (tabs by keyboard): arrow keys move from the focused tab, not from the open panel (app.js v33). Cache v184.
// 2026-11-13 (uncertain tasks): Talk and Notebook tell the journal's proposal for an uncertain task (notebook.js v13,
// app.js v34). Cache v185.
// 2026-11-13 (measured contrast): the agent badge glyph is ink on its tint (app.css v21). Cache v186.
// 2026-11-13 (visual coherence): one announcement per event in Talk, no duplicate sections across Notebook and Lab,
// English first paint (app.js v35, notebook.js v14, conversacion.js v4, consola.js v5). Cache v187.
// 2026-11-13 (Acho expression): uncertainty has its own class; the status mark says waiting, answer, verified,
// needs you, uncertain, refused or silent by form, line and tone (acho_motion.js v3, app.js v36, app.css v22,
// notebook.js v15, acho_sonido.js v2). Cache v188.
// 2026-11-13 (panel flow): opening or refreshing a reading panel speaks once (its own line, when the reading
// settles); the Notebook refresh is busy, never disabled, so focus stays on it (app.js v37, notebook.js v16). Cache v189.
// 2026-11-13 (accessibility proof): failures read as NO_DATA with their cause; the header tells a failed answer from
// an unreachable server; Boundary reading messages and the tray in English (app.js v38, hitl.js v7). Cache v190.
// 2026-11-13 (host truth): each task card names its evidence (origin and full receipt ref); a failed reading tells
// an http error from a silent server (notebook.js v17). An unattested zero is unknown, never "nothing needs you";
// Talk is quiet only over a measured zero (notebook.js v18). Cache v192.
// Acho: a simulated or unchecked result is `proposed`, never verified (acho_motion v4, acho_sonido v3,
// notebook.js v19). Cache v193.
// 2026-11-15 (where am I): the selected tab wears its name, stays in sight however the panel changed, the rail's
// edges fade instead of cutting an icon (app.js v39, app.css v23). Cache v194.
// 2026-11-15 (the Talk cabin): Talk opens with the Brain band (which brain answers, the choice, heads NO_DATA until
// their contract) and a link to the signatures Boundary read; every answer says which model wrote it or that none
// did (cabin_brain.js v1, conversacion.js v5, app.css v24). Cache v195.
// 2026-11-15 (fleet wiring): the merge of #304 into main dropped the Fleet's server route, its cache entry, its CSS
// and its runner; restored (fleet_map.js v1 cached again, app.css v25). Cache v196.
// 2026-11-16 (update state, update-state slice): Settings shows the installed app, the rack's served shell and the real
// update state; this worker answers its own number on request and caches install.js (v2). It still deletes only
// its own old caches, never browser storage. Cache v197.
// 2026-11-16 (participant state): one state grammar (PreceptorEstado in evidence_chip.js v2) for Talk
// (who is here, conversacion.js v6), Lab and Notebook cards (notebook.js v20) and Command's «Needs your decision»
// (app.js v40); its badge styles (app.css v26). States come only from typed rows of existing contracts. Cache v198.
// 2026-11-16 (plans in the panels): a plan written in Talk is told in Talk, Command, Notebook, Lab and Harness with
// five words that never merge (plan_flow.js v1, plan_panels.js v1, plan_composer.js v1, the ?plan=synthetic drawing in
// plan_fixture.js v1); two states join the grammar, proposed and authorized (evidence_chip.js v3); styles (app.css
// v27). Until the plan store exists every panel says NO_DATA with its cause. Cache v199.
// 2026-11-16 (memory from the APP): Settings offers «Your private memory» (memory_onboarding.js v1, app.css v28).
// Cache v200 is the next free number after v199 on main.
// 2026-11-16 (Talk stores plans): the Talk composer stores a plan whole in the private Plan Store (#314), checks the
// ref against its own canonical SHA-256 and reads it back before saying PLAN_STORED; storing is never a task
// (plan_composer.js v2, plan_panels.js v2, app.css v29). Cache v201: v200 is the memory increment, so no number collides.
// 2026-11-17 (companion onboarding): Settings → Node identity gains a companion draft generator
// (companion_onboarding.js v3, app.html, app.css v30). Cache v204.
// app-mvp-trim: four primary tabs; retired 3DFabrika and video proposals; advanced readers on request.
// v207: OpenWorld frame stays honest (world_loaded NO_DATA, fallback link visible). Not a deployment or signed release.
// 2026-11-17 (app-superbot-ux-02): four-zone UX (Chat, Documents, Lab, My node), Technical Options header,
// documents.js v1 for local document management, zonas.js v3 with documentos zone,
// conversacion.js v7 with profile-aware interlocutor, app.js v44, app.css v33. Cache v208.
// 2026-11-17 (app-mvp-v1 fixes): navigation by panel id (not DOM index), documents.js in PWA server,
// profile selector in My node, Technical Options a11y (Escape, arrow keys, focus),
// app.js v46, app.css v34. Cache v209.
// v211 (app-ux-gap-close-01): compact empty Talk, named primary tabs, and
// explicit return from technical mode; CSS v35, JS v47.
// v212 (app-model-slots-01): two independent non-secret owner choices in
// My node; model selection != inference, grant, admission or publication.
// v214 reserved for Day D one-building room draft; separate mini-gate WIP reserved v213.
// v215: shared Android mini available by explicit opt-in in the personal web browser.
// v216 · Lisbon table: docs-only Companion HITL PRs in the room; model at home.
// v217 · My node preliminary Sign deployment: unsigned drafts no longer POST Aduana.
// v218 · Documents tab icon restored after i18n updates; CSS v40.
// v219 · Technical options live in My node; Talk gives human text and detailed NO_DATA on request.
// v220 · Notebook owns documents, Lab owns loops; Node identity first, guide last; no Back to MVP tab.
// v221 · Five tabs only; Memory in Notebook, Boundary/Harness in Lab, all main sections closed.
// v222 · Illustrated MVP navigation (bubble, note + pencil, test tube, hex node); Open World globe retained; Talk model menu focus.
// v223 · Accessible violet OS / verifiable connection / reversible My node & Open World pause, clean Talk, aligned composer.
// v224 · Sixth Settings panel, browser-only day/night, text size and reduced motion; Kill switch moved out of header.
// v225 · Operations Data, installation guide first in My node, and Talk's in-flight crab.
// v227 · canonical Open World crab body reused for Talk, offline; v226 was reserved by Superbot.
// v228 · test-port-only, expressly simulated crab preview; optional and manually dismissible.
// v229 · Talk companion dock stays visible before composer; WEB crab waves while idle, walks on pending.
// v230 · unboxed crab at 70% scale; no visible Talk idle text, status still accessible.
// v231 · My node three-step guide and visible admission disclosure, without automatic requests.
// v232 · block historic tab-change Sting unless owner enabled Acho audio explicitly.
// v234 · owner first-run and Open World crab full-width enhancements originated in isolated PRs.
// v235 · unified source of both PRs, cache and CSS pin reconciled for Android parity.
// v236 · owner-controlled Mini project importer, no identity authority.
// v243 · Every visible control in Operations Data, Lab and My node is a 44 px touch target.
// v242 · Refusal blocks wherever it appears; Create building waits for the backend lifecycle (admitted, signed, ready).
// v241 · My node reads preceptoros.node-lifecycle/1: who acts next, partial or foreign answers never LIVE, refusal and revoke say how to continue.
// v240 · Five panel titles that repeat their tab are visually hidden (kept for readers); Settings shows the verified release.
// v239 · My node shows a ten-stage ladder from backend readings and the Beelink APP can send the consented intake.
// v238 · Talk offers an explicit private-orchestrator route only when the owner APK bridge exists; Local Mini stays default.
// v237 · Operations Data now reads canonical same-origin LAB benchmark receipts and harness metadata; no browser copy or process-live inference.
// v251 (2026-11-26): direct Hexelion Talk retries reuse a durable request ID; stop-waiting is explicit.
// v281: new declarative Talk selector and its contract draft.
// v282: base de Misiones en Operations Data.
const Cache = "preceptoros-armazon-v282";
const Armazon = ["/preceptor_selector.js?v=1", "/preceptor_selector.css?v=1", "/install.js?v=2", "/assets/icono-192.png?v=2", "/assets/icono-512.png?v=2", "/assets/icono-512-maskable.png?v=2", "/", "/app", "/app.html", "/app.css?v=80", "/app.js?v=63", "/avatar_voice.js?v=9", "/assets/avatar-github.png", "/face/bubble/openworld_crab_body.js?v=1", "/talk_crab_canvas.js?v=7", "/notebook.js?v=26", "/acho_sonido.js?v=3", "/audio_accessibility.js?v=5", "/memory_onboarding.js?v=1", "/conversacion.js?v=11", "/cabin_brain.js?v=3", "/fleet_map.js?v=1", "/plan_flow.js?v=1", "/plan_fixture.js?v=1", "/superbot_talk.js?v=5", "/mvp_first_run.js?v=3", "/plan_panels.js?v=3", "/plan_composer.js?v=2", "/evidence_chip.js?v=4", "/energia_ui.js?v=2", "/talk_all.js?v=2", "/acho_voice_nav.js?v=1", "/connection_badge.js?v=1", "/talk_copy.js?v=1", "/modelos_web.js?v=7", "/connection_guard.js?v=1", "/ui_preferences.js?v=1", "/keep_device.js?v=1", "/acho_motion.js?v=4", "/team.js?v=2", "/hitl.js?v=7", "/hitl.css?v=5", "/insertor.js?v=2", "/creation_publish.js?v=2", "/creation_voice.js?v=1", "/node_registration.js?v=4", "/node_building.js?v=3", "/companion_onboarding.js?v=5", "/zonas.js?v=7", "/documents.js?v=1", "/owner_model_slots.js?v=1", "/mini_project_guide.js?v=1", "/mini_recovery.js?v=1", "/offline_mini.js?v=1", "/browser_mini_gate.js?v=4",
                 "/transicion.js?v=2", "/sting.js?v=1", "/manifest.json",
                 // La brújula conserva su módulo y SVG. La hoja ornamental
                 // quedó en legacy; la estructura mínima no carga ese CSS.
                 "/compass.js?v=39", "/assets/compass.svg?v=39"];

self.addEventListener("install", (e) => {
  // skipWaiting: sin esto, el service worker nuevo espera a que se cierren
  // todas las pestanas viejas. En un movil "cerrar la pestana" no es un gesto
  // que la gente haga, asi que la actualizacion no llegaba nunca.
  self.skipWaiting();
  e.waitUntil(caches.open(Cache).then((c) => c.addAll(Armazon)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) =>
    Promise.all(ks.filter((k) => k !== Cache).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// The page asks which shell this worker keeps; the answer is the cache name, nothing from memory or /api/.
self.addEventListener("message", (e) => {
  if (!e.data || e.data.type !== "shell-version" || !e.ports || !e.ports[0]) return;
  e.ports[0].postMessage({type: "shell-version", cache: Cache, files: Armazon.length});
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.pathname.startsWith("/api/")) return;   // nunca de la caché
  e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request)));
});
