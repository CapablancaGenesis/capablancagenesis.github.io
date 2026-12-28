(() => {
  'use strict';
  const db = window.supabase.createClient(CONFIG.url, CONFIG.clave);
  const app = document.getElementById('app');
  const E = t => String(t ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const $ = (s, d = document) => d.querySelector(s);
  const url = new URLSearchParams(location.search), vista = url.get('v');
  // Vista previa del administrador: «como» es una cuenta, una persona del árbol, «nueva» o «puerta».
  const como = url.get('como');
  let yo = null, previa = false, propias = [];

  const LIMITE = 'Esta web se dedica al apellido Capablanca. Se añaden quienes lo llevan, sus cónyuges y sus hijos. Las familias de los cónyuges se pueden consultar, pero no se amplían aquí.';

  const CAMPO = {
    nombre: 'Corregir el nombre', nace: 'Corregir el nacimiento', muere: 'Corregir la muerte',
    oficio: 'Decir a qué se dedicó', conyuge: 'Añadir a su cónyuge', hijo: 'Añadir a un hijo o una hija',
    nota: 'Contar algo o aportar un documento', ficha: 'Pide su sitio en el árbol'
  };
  // Lo que va en la ficha y no es un dato del árbol se guarda como nota con su tema (dato.t).
  const TEMA = { boda: 'Su boda', estudios: 'Sus estudios', vida: 'Su vida' };
  const asunto = p => TEMA[p.dato.t] || CAMPO[p.campo];
  const PISTA = {
    nombre: 'Nombre y apellidos correctos', nace: 'Fecha y lugar de nacimiento', muere: 'Fecha y lugar de la muerte',
    oficio: 'Oficio o carrera', conyuge: 'Nombre y apellidos del cónyuge', hijo: 'Nombre y apellidos', nota: 'Escríbelo aquí'
  };
  const FALLO = [
    [/invalid login/i, 'El correo o la contraseña no son correctos.'],
    [/already registered/i, 'Ese correo ya tiene cuenta. Pulsa «Ya tengo cuenta».'],
    [/password/i, 'La contraseña debe tener al menos 8 caracteres.'],
    [/not confirmed/i, 'Falta confirmar el correo: abre el mensaje que te hemos enviado.'],
    [/rate limit|too many/i, 'Demasiados intentos. Espera unos minutos.'],
    [/fetch|network/i, 'No hay conexión. Vuelve a intentarlo.']
  ];
  const fallo = e => (FALLO.find(f => f[0].test(e.message)) || [0, `No se ha podido hacer. Vuelve a intentarlo. (${e.message})`])[1];
  const pide = async q => { const { data, error } = await q; if (error) throw error; return data; };

  // Desactiva el botón mientras trabaja y muestra el resultado o el error al lado.
  async function haz(boton, aviso, tarea) {
    boton.disabled = true; aviso.className = 'aviso'; aviso.textContent = 'Un momento…';
    try { aviso.textContent = await tarea() || ''; return true; }
    catch (e) { console.error(e); aviso.className = 'aviso mal'; aviso.textContent = fallo(e); return false; }
    finally { boton.disabled = false; }
  }
  const salir = async () => { await db.auth.signOut(); location.href = './'; };

  /* ---- El permiso se pregunta antes que nada: al pedir la cuenta o, si ya la tenía, al entrar por primera vez ---- */
  const PREGUNTA = '¿Quieres que la familia te vea en el árbol?';
  const VEN = 'Solo entran los Capablanca que Miguel aprueba. Si dices que sí, queda así; si un día quieres dejar de salir, se lo pides a Miguel.';
  const OPCION = [['si', 'Sí, que me vean', 'Tu nombre sale en tu sitio del árbol.'], ['no', 'Por ahora no', 'En tu lugar pone «Familiar sin nombrar». Puedes decir que sí más adelante.']];
  function decide() {
    app.innerHTML = `<div class="puerta"><h1>Capablanca</h1><div class="hoja"><h2>${PREGUNTA}</h2><p class="muted">${VEN}</p>
      ${OPCION.map(o => `<button class="op" data-o="${o[0]}"><b>${o[1]}</b><span>${o[2]}</span></button>`).join('')}<p class="aviso" role="status"></p></div></div>`;
    app.querySelectorAll('.op').forEach(b => b.onclick = async () => {
      if (await haz(b, $('.aviso'), () => guardaPermiso(b.dataset.o === 'si'))) await sitio();
    });
  }
  // Lo contestado se apunta en la cuenta, para no volver a preguntarlo.
  async function guardaPermiso(si) {
    if (si) { await pide(db.rpc('dar_permiso', { si })); yo.permiso = true; }
    await pide(db.auth.updateUser({ data: { permiso: 'contestado' } }));
  }

  /* ---- Entrada ---- */
  function puerta(nueva) {
    app.innerHTML = `${franja()}<div class="puerta"><h1>Capablanca</h1><form class="hoja">
      <h2>${nueva ? 'Pedir acceso' : 'Entrar'}</h2>
      <p class="muted">${nueva ? 'Este sitio es solo para la familia. Miguel revisa cada petición antes de abrir la puerta. ' + LIMITE : 'Sitio privado de la familia Capablanca.'}</p>
      ${nueva ? `<fieldset><legend>${PREGUNTA}</legend><p class="muted">${VEN}</p>${OPCION.map(o => `<label class="op"><input type="radio" name="ve" value="${o[0]}" required><span><b>${o[1]}</b><span>${o[2]}</span></span></label>`).join('')}</fieldset>
      <label for="nombre">Tu nombre y tus dos apellidos</label><input id="nombre" required minlength="5" maxlength="120" autocomplete="name">` : ''}
      <label for="correo">Correo</label><input id="correo" type="email" required autocomplete="email">
      <label for="clave">Contraseña</label><input id="clave" type="password" required minlength="8" autocomplete="${nueva ? 'new-password' : 'current-password'}">
      <button class="si">${nueva ? 'Pedir acceso' : 'Entrar'}</button>
      <p class="aviso" role="status"></p>
      <button type="button" class="liso" id="otra">${nueva ? 'Ya tengo cuenta' : 'No tengo cuenta: pedir acceso'}</button>
      ${nueva ? '' : '<p class="muted">¿Has olvidado la contraseña? Escribe a <a href="mailto:CapablancaGenesis@icloud.com">CapablancaGenesis@icloud.com</a>.</p>'}
    </form></div>`;
    $('#otra').onclick = () => puerta(!nueva);
    $('form').onsubmit = async e => {
      e.preventDefault();
      if (previa) { $('.aviso').textContent = 'Vista previa: aquí no se envía nada.'; return; }
      const c = { email: $('#correo').value.trim(), password: $('#clave').value };
      let sesion;
      const ok = await haz($('button.si'), $('.aviso'), async () => {
        if (nueva) c.options = { data: { nombre: $('#nombre').value.trim(), permiso: $('[name=ve]:checked').value } };
        sesion = (await pide(nueva ? db.auth.signUp(c) : db.auth.signInWithPassword(c))).session;
        return sesion ? '' : 'Te hemos enviado un correo. Ábrelo para confirmar tu cuenta y vuelve aquí.';
      });
      if (ok && sesion) inicio();
    };
  }
  function espera() {
    const no = yo.estado === 'rechazado';
    app.innerHTML = `${franja()}<div class="puerta"><h1>Capablanca</h1><div class="hoja"><h2>${no ? 'Sin acceso' : 'Petición recibida'}</h2>
      <p>${no ? 'Tu cuenta no tiene acceso al sitio. Si crees que es un error, escribe a' : `${E(yo.nombre)}, Miguel tiene que aprobar tu cuenta. Vuelve a entrar más adelante con tu correo y tu contraseña. Si tienes prisa, escribe a`} <a href="mailto:CapablancaGenesis@icloud.com">CapablancaGenesis@icloud.com</a>.</p>
      <button class="si" id="otra">Comprobar otra vez</button><button class="liso" id="sal">Salir</button></div></div>`;
    $('#otra').onclick = inicio; $('#sal').onclick = previa ? volver : salir;
  }

  /* ---- Las tres vistas de Miguel: administrar, la suya y la de cualquier otro ---- */
  const volver = () => { location.href = '?v=revisar'; };
  const franja = () => previa ? `<div class="franja" role="status" style="position:fixed;z-index:9;left:0;right:0;bottom:0;display:flex;flex-wrap:wrap;gap:4px 20px;align-items:center;justify-content:center;padding:10px 16px;background:#ffb627;color:#3b2600;font:500 16px/1.4 'Hanken Grotesk',Helvetica,sans-serif"><span><b>Vista previa.</b> ${como === 'puerta' ? 'Así ve la web quien no tiene cuenta.' : como === 'nueva' ? 'Así la ve quien tiene cuenta, pero no está unido al árbol.' : `Así ve la web ${E(yo.nombre)}.`} No se guarda nada.</span><a href="?v=revisar" style="color:#3b2600;font-weight:700;padding:10px 0">Volver a administrar</a></div>` : '';

  // La misma respuesta que da la base de datos a esa persona, calculada con la lista que solo lee el administrador.
  function familiaDe(quien, arbol, cambios) {
    const I = new Map(arbol.map(p => [p.id, p])), r = [];
    const dato = (p, campo) => cambios.filter(c => c.ref === p.id && c.campo === campo).pop()?.dato.v ?? p[campo];
    const sube = (id, via) => {
      const p = I.get(id); if (!p || via.length > 9) return;
      r.push(via.length > 2 ? { id, via, mujer: p.mujer, vive: p.vive } : { id, via, mujer: p.mujer, vive: p.vive, nombre: dato(p, 'nombre'), nace: dato(p, 'nace'), muere: dato(p, 'muere') });
      sube(p.padre, via + 'P'); sube(p.madre, via + 'M');
    };
    sube(quien, '');
    return r.sort((a, b) => a.via.length - b.via.length || (a.via < b.via ? 1 : -1));
  }
  async function ponerse() {
    previa = true;
    if (como === 'puerta') return;
    if (como === 'nueva') { yo = { id: '', nombre: 'Nombre de quien entra', estado: 'aprobado', admin: false, persona: null, permiso: false }; return; }
    const [m, p] = await Promise.all([
      /^[0-9a-f-]{36}$/.test(como) ? pide(db.from('miembros').select('*').eq('id', como).maybeSingle()) : pide(db.from('miembros').select('*').eq('persona', como).maybeSingle()),
      pide(db.from('personas').select('*').eq('id', como).maybeSingle())
    ]);
    if (!m && !p) return volver();
    yo = m ? { ...m, admin: false } : { id: '', nombre: p.nombre, estado: 'aprobado', admin: false, persona: p.id, permiso: false };
  }

  /* ---- Página de Miguel y propuestas de cada uno ---- */
  const barra = () => previa ? `<div class="arriba"><a href="?v=como&como=${E(como)}">Volver al sitio</a></div>${franja()}` : `<div class="arriba">${yo.admin ? `<b>Vista:</b>${[['revisar', 'Administrar'], ['uso', 'Uso de la web']].map(([v, t]) => vista === v ? `<span aria-current="page">${t}</span>` : `<a href="?v=${v}">${t}</a>`).join('')}<a href="./">La mía, como usuario</a><a href="?v=revisar#otro">La de otro</a>` : '<a href="./">Volver al sitio</a>'}<button class="liso" id="sal">Salir</button></div>`;
  const hora = t => `${fecha(t)} a las ${new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`;
  const fecha = t => new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const DATO = { v: 'Dato', l: 'Lugar', n: 'Nombre y apellidos', b: 'Nacimiento', d: 'Muerte', texto: 'Lo que ha escrito' };
  const ESTADO = { pendiente: 'Pendiente de revisar', aprobada: 'Aprobada', rechazada: 'No aprobada' };
  const visibles = d => Object.keys(DATO).filter(k => k in d);

  async function mias() {
    const p = !yo.id ? [] : await pide(db.from('propuestas').select('*').eq('autor', yo.id).order('id', { ascending: false }));
    app.innerHTML = `<div class="panel">${barra()}<h1>Mis propuestas</h1>${p.length ? p.map(x => `<div class="caso"><h3>${E(x.sobre)}</h3>
      <p class="muted">${asunto(x)}. ${fecha(x.creado)}</p>${visibles(x.dato).filter(k => x.dato[k]).map(k => `<p><b>${DATO[k]}:</b> ${E(x.dato[k])}</p>`).join('')}
      <p><b>${ESTADO[x.estado]}</b>${x.respuesta ? `. ${E(x.respuesta)}` : ''}</p></div>`).join('') : '<p>Todavía no has propuesto nada. En la ficha de cada persona de tu familia directa está «Modificar esta ficha». En todas las fichas y documentos, «Contar algo o aportar un documento».</p>'}</div>`;
    if (!previa) $('#sal').onclick = salir;
  }

  async function revisar() {
    const [gente, todas, arbol] = await Promise.all([
      pide(db.from('miembros').select('*').order('creado')),
      pide(db.from('propuestas').select('*').order('id', { ascending: false }).limit(500)),
      pide(db.from('personas').select('*').order('nombre'))
    ]);
    // «Nombre (años), de padre y madre»: así se distinguen los que se llaman igual.
    const I = new Map(arbol.map(p => [p.id, p])), llano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z]+/).filter(w => w && !/^(de|del|la|las|los|y)$/.test(w));
    const rotulo = p => `${p.nombre}${p.nace || p.muere ? ` (${[p.nace, p.muere].map(t => t.replace(/^\d+ de \S+ de /, '').replace(/, .*/, '')).filter(Boolean).join(' – ')})` : ''}${p.padre || p.madre ? `, de ${[p.padre, p.madre].map(k => I.get(k)?.nombre).filter(Boolean).join(' y ')}` : ''}`;
    const porRotulo = new Map(arbol.map(p => [rotulo(p), p.id]));
    const parecido = m => { const w = llano(m.nombre), r = arbol.filter(p => { const q = llano(p.nombre); return w.length > 1 && w.every(x => q.includes(x)); }); return r.length === 1 ? r[0].id : null; };
    const quien = id => gente.find(m => m.id === id)?.nombre || 'Alguien que ya no está';
    const piden = gente.filter(m => m.estado === 'pendiente'), pend = todas.filter(p => p.estado === 'pendiente').reverse();
    const hechas = todas.filter(p => p.estado !== 'pendiente');
    // El permiso lo da cada uno desde su cuenta: aquí solo se ve si consta.
    const PERM = ['<b>Sin permiso</b> La familia no ve su nombre. Solo lo puede dar esa persona, al entrar con su cuenta.', '<b>✓ Ha dado permiso</b> La familia ve su nombre en el árbol.'];
    const persona = (m, b) => `<div class="caso" data-m="${m.id}"><h3>${E(m.nombre)}</h3><p>${m.parentesco ? `Sus padres: ${E(m.parentesco)}` : ''}</p><p class="muted">${E(m.correo)}. Pidió entrar el ${hora(m.creado)}.${m.estado === 'aprobado' && m.id !== yo.id && 'aprobado' in m ? m.aprobado ? ` Aprobado el ${hora(m.aprobado)}.` : ' La hora en que se aprobó no quedó guardada.' : ''}</p>
      ${m.estado === 'rechazado' || !arbol.length ? '' : `<label>Quién es en el árbol<input data-q data-g="${E(m.persona ? rotulo(I.get(m.persona) || { nombre: '' }) : '')}" list="arbol" placeholder="Escribe su nombre y elige" value="${E(m.persona || parecido(m) ? rotulo(I.get(m.persona || parecido(m)) || { nombre: '' }) : '')}"></label><p class="est" role="status"></p>${m.estado === 'aprobado' ? `<p class="est ${m.permiso ? 'bien' : 'falta'}" data-perm>${PERM[+!!m.permiso]}</p>` : ''}`}<div class="botones">${b}</div><p class="aviso" role="status"></p></div>`;
    // Si lo que pone la casilla es lo guardado, y qué hay que pulsar si no lo es.
    const marca = caso => {
      const q = $('[data-q]', caso); if (!q) return;
      const t = q.value.trim(), g = q.dataset.g, igual = t === g, u = $('[data-u]', caso), est = $('.est', caso), ok = igual && !!g;
      est.className = 'est ' + (ok ? 'bien' : 'falta');
      const boton = u ? 'Pulsa «Guardar quién es»' : 'Se guardará al pulsar «Dejar entrar»';
      est.innerHTML = ok ? '<b>✓ Guardado</b>' : `<b>Sin guardar</b> ${igual ? 'Esta cuenta no está unida a nadie del árbol. Escribe su nombre y elige.' : !t ? `La casilla está vacía. ${boton} si quieres separar esta cuenta del árbol.` : g ? `Has cambiado a la persona. ${boton}.` : `Comprueba que es esta persona. ${boton}.`}`;
      if (u) u.hidden = igual;
    };
    // Qué es quien propone de la persona de la ficha, para que Miguel lo vea al decidir.
    const lazo = p => {
      const a = gente.find(m => m.id === p.autor)?.persona; if (/^(doc |P\d)/.test(p.ref) || !I.has(p.ref)) return '';
      if (!a) return 'Esa cuenta no está unida a nadie del árbol.';
      if (a === p.ref) return 'Es su propia ficha.';
      const lejos = (de, hasta) => { let v = [de]; for (let n = 1; n < 14; n++) { v = v.flatMap(k => [I.get(k)?.padre, I.get(k)?.madre]).filter(Boolean); if (v.includes(hasta)) return n; } return 0; };
      const baja = lejos(a, p.ref), sube = lejos(p.ref, a);
      if (baja) return `Es descendiente directo: ${['', 'hijo o hija', 'nieto o nieta', 'bisnieto o bisnieta', 'tataranieto o tataranieta'][baja] || `${baja} generaciones`}.`;
      if (sube) return `Es su ${['', 'padre o madre', 'abuelo o abuela', 'bisabuelo o bisabuela'][sube] || 'antepasado'}.`;
      if (arbol.some(h => [h.padre, h.madre].includes(a) && [h.padre, h.madre].includes(p.ref))) return 'Es su cónyuge.';
      return 'No consta como familiar directo.';
    };
    const comun = c => /^doc /.test(c.ref) || c.campo === 'ficha' || I.get(c.ref)?.vive === false;
    app.innerHTML = `<div class="panel">${barra()}<datalist id="arbol">${arbol.map(p => `<option value="${E(rotulo(p))}">`).join('')}</datalist><h1>Administrar</h1><p class="muted">Esta página solo la ves tú.</p>
      <h2>Quieren entrar (${piden.length})</h2>${piden.map(m => persona(m, '<button class="si" data-e="aprobado">Dejar entrar</button><button data-e="rechazado">No dejar entrar</button>')).join('') || '<p>Nadie está esperando.</p>'}
      <h2>Cambios propuestos (${pend.length})</h2>${pend.map(p => `<div class="caso" data-p="${p.id}"><h3>${E(p.sobre)}</h3>
        <p class="muted">${asunto(p)}. Lo propone ${E(quien(p.autor))}, ${fecha(p.creado)}. ${E(lazo(p))}</p>
        ${visibles(p.dato).map(k => `<label>${DATO[k]}<${k === 'texto' || p.campo === 'nota' ? 'textarea rows="5"' : 'input'} data-k="${k}"${k === 'texto' || p.campo === 'nota' ? `>${E(p.dato[k])}</textarea>` : ` value="${E(p.dato[k])}">`}</label>`).join('')}
        ${p.campo === 'hijo' ? `<p>${!p.dato.vive ? 'Dice que ha fallecido.' : p.dato.tuyo ? 'Vive. Es descendiente de quien lo propone, que dice tener su permiso o, si es menor, el de sus padres.' : 'Es quien lo propone y da permiso para salir con su nombre.'}</p>` : ''}
        ${p.campo === 'ficha' ? `<p>${p.dato.ancla ? 'Al aprobar, aparecerá en su sitio del árbol. Quien viva y no haya dado permiso saldrá sin nombre.' : 'Todavía no se une a nadie del árbol: al aprobar, queda anotado, pero hay que buscarle el sitio.'}</p>` : ''}
        ${p.campo === 'conyuge' && p.dato.id ? `<p>Vive y ya está en el árbol${I.has(p.dato.id) ? ` como ${E(rotulo(I.get(p.dato.id)))}` : ''}. Quien lo propone dice tener su permiso: al aprobar, la familia verá su nombre.</p>` : ''}
        ${p.campo === 'conyuge' && p.dato.id || comun(p) || !arbol.length ? '' : `<p>${p.campo === 'hijo' ? 'Su padre o su madre vive: la familia lo verá cuando esa persona deje que la vean.' : ['nombre', 'nace', 'muere'].includes(p.campo) ? 'Es una persona que no sale en el árbol común: el cambio solo lo verá su familia.' : 'Es una persona que no sale en el árbol común: al aprobar queda anotado aquí, para que lo pases a tu árbol.'}</p>`}
        ${['hijo', 'conyuge'].includes(p.campo) && !(p.campo === 'conyuge' && p.dato.id) && I.has(p.ref) && !llano(I.get(p.ref).nombre).includes('capablanca') ? '<p class="mal">Ojo: amplía una rama que ya no lleva el apellido Capablanca.</p>' : ''}
        <p><b>Cómo lo sabe:</b> ${E(p.fuente || 'no lo dice')}</p>
        ${p.archivos.map((a, i) => `<button class="liso" data-a="${E(a)}">Ver el archivo ${i + 1}</button> `).join('')}
        <label>Respuesta para quien lo propone, si quieres<input data-r maxlength="2000"></label>
        <div class="botones"><button class="si" data-e="aprobada">Aprobar</button><button data-e="rechazada">No aprobar</button></div><p class="aviso" role="status"></p></div>`).join('') || '<p>No hay nada pendiente.</p>'}
      <h2 id="otro">Ver la web como otra persona</h2><p>Verás lo mismo que esa persona al entrar, tenga ya cuenta o no. No se guarda nada de lo que hagas.</p>
      <form id="ver"><label for="cq">Persona del árbol</label><input id="cq" list="arbol" placeholder="Escribe su nombre y elige"><div class="botones"><button class="si">Ver como esta persona</button><button type="button" data-ir="nueva">Ver como alguien sin unir al árbol</button><button type="button" data-ir="puerta">Ver como quien no tiene cuenta</button></div><p class="aviso" role="status"></p></form>
      <h2>Miembros</h2>${gente.filter(m => m.estado === 'aprobado').map(m => persona(m, '<button data-u>Guardar quién es</button>' + (m.permiso ? '<button data-oculta>Dejar de mostrar su nombre</button>' : '') + (m.id === yo.id ? '' : `<button data-ir="${m.id}">Ver la web como ${E(m.nombre)}</button>` + '<button data-e="rechazado">Quitar el acceso</button>'))).join('')}
      ${gente.some(m => m.estado === 'rechazado') ? `<h2>Sin acceso</h2>${gente.filter(m => m.estado === 'rechazado').map(m => persona(m, '<button data-e="aprobado">Dejar entrar</button>')).join('')}` : ''}
      <h2>Ya revisado</h2>${hechas.map(p => `<div class="caso" data-p="${p.id}"><h3>${E(p.sobre)}</h3><p class="muted">${asunto(p)}. ${E(quien(p.autor))}. ${ESTADO[p.estado]}</p><p>${E(p.dato.v || p.dato.n || p.dato.texto)}</p><div class="botones">${p.estado === 'aprobada' ? '<button data-e="rechazada">Quitarlo de la web</button>' : ''}<button data-e="pendiente">Volver a revisarlo</button></div><p class="aviso" role="status"></p></div>`).join('') || '<p>Todavía nada.</p>'}
      <h2>Textos del sitio</h2><p>Aquí se carga el archivo con el árbol, la historia y los documentos cuando hay una versión nueva.</p>
      <label for="arch">Archivo contenido.json</label><input type="file" id="arch" accept=".json"><p class="aviso" id="carga" role="status"></p></div>`;
    $('#sal').onclick = salir;
    document.querySelectorAll('.caso').forEach(marca);
    $('.panel').oninput = e => { if (e.target.matches('[data-q]')) { const c = e.target.closest('.caso'); $('.aviso', c).textContent = ''; marca(c); } };
    $('#ver').onsubmit = e => {
      e.preventDefault();
      const id = porRotulo.get($('#cq').value.trim());
      if (id) location.href = `?v=como&como=${encodeURIComponent(id)}`;
      else { const a = $('#ver .aviso'); a.className = 'aviso mal'; a.textContent = arbol.length ? 'Elige a la persona en la lista que sale al escribir.' : 'Primero hay que cargar el contenido, al final de esta página.'; }
    };
    if (location.hash === '#otro') $('#otro').scrollIntoView();
    $('.panel').onclick = async e => {
      const ir = e.target.closest('[data-ir]'); if (ir) { location.href = `?v=como&como=${ir.dataset.ir}`; return; }
      const b = e.target.closest('button'), caso = b?.closest('.caso'); if (!caso) return;
      const aviso = $('.aviso', caso);
      // Quien quiera dejar de salir se lo pide a Miguel. Soltar a la persona y volver a unirla le retira el permiso.
      if ('oculta' in b.dataset) {
        const m = gente.find(x => x.id === caso.dataset.m);
        if (await haz(b, aviso, async () => { for (const quien of [null, m.persona]) await pide(db.rpc('enlazar', { miembro: m.id, quien })); })) { const y = scrollY; await revisar(); scrollTo(0, y); }
        return;
      }
      if (b.dataset.a) {
        const v = window.open('', '_blank');
        const ok = await haz(b, aviso, async () => { const { signedUrl } = await pide(db.storage.from('aportes').createSignedUrl(b.dataset.a, 300)); v.location = signedUrl; });
        if (!ok) v?.close();
        return;
      }
      const estado = b.dataset.e, q = $('[data-q]', caso); if (!estado && !('u' in b.dataset)) return;
      // Se guarda quién es antes de abrirle la puerta, para que al entrar ya vea a los suyos.
      if (q && estado !== 'rechazado') {
        const t = q.value.trim(), quien = porRotulo.get(t) || null;
        if (t && !quien) { aviso.className = 'aviso mal'; aviso.textContent = 'Elige a la persona en la lista que sale al escribir, o deja la casilla vacía.'; return; }
        if (!await haz(b, aviso, async () => { await pide(db.rpc('enlazar', { miembro: caso.dataset.m, quien })); return ''; })) return;
        if (q.dataset.g !== t) { $('[data-oculta]', caso)?.remove(); const p = $('[data-perm]', caso); if (p) { p.className = 'est falta'; p.innerHTML = PERM[0]; } }
        q.dataset.g = t; marca(caso);
        if (!estado) return;
      }
      const ok = await haz(b, aviso, async () => {
        let filas;
        if (caso.dataset.m) filas = await pide(db.from('miembros').update({ estado }).eq('id', caso.dataset.m).select('id'));
        else {
          const p = todas.find(x => x.id === +caso.dataset.p), dato = { ...p.dato }, r = $('[data-r]', caso);
          caso.querySelectorAll('[data-k]').forEach(i => dato[i.dataset.k] = i.value.trim());
          // Si ese hijo ya está en el árbol, se anota quién es para que no salga dos veces.
          if (p.campo === 'hijo' && estado === 'aprobada') {
            const suyos = arbol.filter(x => [x.padre, x.madre].includes(p.ref)), es = suyos.find(x => x.id === dato.id) || suyos.find(x => llano(x.nombre).join() === llano(dato.n).join());
            if (es) dato.id = es.id; else delete dato.id;
          }
          filas = await pide(db.from('propuestas').update({ estado, dato, respuesta: r ? r.value.trim() : p.respuesta, revisado: estado === 'pendiente' ? null : new Date().toISOString() }).eq('id', p.id).select('id'));
        }
        if (!filas.length) throw Error('sin cambios');
      });
      if (ok) { const y = scrollY; await revisar(); scrollTo(0, y); }
    };
    $('#arch').onchange = e => haz(e.target, $('#carga'), async () => {
      const d = JSON.parse(await e.target.files[0].text());
      if (!d.contenido?.sitio || !d.personas?.length) throw Error('archivo equivocado');
      const c = d.contenido;
      await pide(db.rpc('cargar_personas', { lista: d.personas }));
      // La página va la última: si algo falla antes, el sitio sigue como estaba.
      for (const clave of Object.keys(c).sort((x, y) => (x === 'sitio') - (y === 'sitio'))) {
        const dato = { texto: c[clave], cambiado: new Date().toISOString() };
        const hay = await pide(db.from('contenido').update(dato).eq('clave', clave).select('clave'));
        if (!hay.length) await pide(db.from('contenido').insert({ clave, ...dato }));
      }
      setTimeout(revisar, 1500);
      return 'Cargado. Ya se ve en el sitio.';
    });
  }

  /* ---- Uso de la web, como en la del club: solo lo ve Miguel ---- */
  const VISTA = { inicio: 'Tú (la portada)', arbol: 'El árbol', historia: 'La historia', documentos: 'Documentos', persona: 'Páginas de personas', familia: 'Familias de los cónyuges', doc: 'Un documento abierto', mias: 'Mis propuestas' };
  // Se apunta el apartado, nunca la persona ni el documento. Si falla, la web sigue igual.
  const apunta = que => { if (!previa) pide(db.rpc('apunta_uso', { que })).catch(() => {}); };
  function apartado() {
    const m = location.hash.match(/^#(doc|persona|linea|mio|familia)-/);
    if (m) return { doc: 'doc', familia: 'familia' }[m[1]] || 'persona';
    return document.querySelector('.pag:not([hidden])')?.id.slice(2) || 'inicio';
  }

  async function uso() {
    const [gente, arbol, datos] = await Promise.all([
      pide(db.from('miembros').select('*').order('creado', { ascending: false })),
      pide(db.from('personas').select('*')),
      pide(db.rpc('uso_resumen')).catch(e => { console.error(e); return null; })
    ]);
    const cabeza = `<div class="panel">${barra()}<h1>Uso de la web</h1><p class="muted">Esta página solo la ves tú.</p>`;
    if (!datos) {
      app.innerHTML = `${cabeza}<p>No se han podido leer los datos. Si todavía no has pegado el texto 6 en Supabase, falta ese paso.</p></div>`;
      $('#sal').onclick = salir; return;
    }
    const U = new Map(datos.map(u => [u.miembro, u])), semana = Date.now() - 7 * 864e5;
    const llano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    // Por apellidos: desde «Capablanca» si lo lleva; si no, sin la primera palabra.
    const apellidos = n => { const t = llano(n).trim(), k = t.indexOf('capablanca'); return (k >= 0 ? t.slice(k) : t.replace(/^\S+\s+/, '')) + ' ' + t; };
    const ano = p => +(/\d{4}/.exec(p?.nace || '') || [9999])[0];
    const hace = t => { if (!t) return 'nunca'; const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 864e5); return d < 1 ? 'hoy' : d === 1 ? 'ayer' : `hace ${d} días`; };
    const orden = v => Object.entries(v).sort((a, b) => b[1] - a[1]);
    const dentro = gente.filter(m => m.estado === 'aprobado').map(m => ({ ...m, ...(U.get(m.id) || { ultimo: null, entradas: 0, vistas: {} }) }));
    const otros = dentro.filter(m => !m.admin), esperan = gente.filter(m => m.estado === 'pendiente').length;
    const total = {}; for (const m of otros) for (const [k, n] of Object.entries(m.vistas)) total[k] = (total[k] || 0) + n;
    const barras = orden(total), tope = barras[0]?.[1], con = new Set(gente.map(m => m.persona));
    const sin = arbol.filter(p => p.vive && !con.has(p.id) && llano(p.nombre).includes('capablanca')).sort((a, b) => apellidos(a.nombre).localeCompare(apellidos(b.nombre)) || ano(a) - ano(b));
    const cifra = (t, n, d) => `<div><span>${t}</span><b>${n}</b><span>${d}</span></div>`;
    const COL = [['Alta', m => +new Date(m.aprobado || m.creado)], ['Miembro', m => apellidos(m.nombre)], ['Último acceso', m => +new Date(m.ultimo || 0)], ['Entradas', m => m.entradas], ['Lo que más mira', m => VISTA[orden(m.vistas)[0]?.[0]] || '']];
    let col = 0, dir = -1;
    const tabla = () => {
      const v = COL[col][1], l = [...dentro].sort((a, b) => dir * (typeof v(a) === 'string' ? v(a).localeCompare(v(b)) : v(a) - v(b)));
      $('#altas').innerHTML = `<thead><tr>${COL.map(([t], i) => `<th${i === col ? ` aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button class="liso" data-c="${i}">${t}${i === col ? dir > 0 ? ' ▲' : ' ▼' : ''}</button></th>`).join('')}</tr></thead><tbody>${l.map(m => `<tr><td>${new Date(m.aprobado || m.creado).toLocaleDateString('es-ES')}</td><td>${E(m.nombre)}${m.admin ? ' <span class="muted">(administrador)</span>' : ''}</td><td>${hace(m.ultimo)}</td><td>${m.entradas}</td><td>${E(COL[4][1](m) || '—')}</td></tr>`).join('')}</tbody>`;
    };
    const desde = datos[0]?.desde;
    app.innerHTML = `${cabeza}<div class="cifras">
      ${cifra('Miembros con acceso', dentro.length, esperan ? `<a href="?v=revisar">${esperan} ${esperan === 1 ? 'espera' : 'esperan'} tu aprobación</a>` : 'nadie está esperando')}
      ${cifra('Altas esta semana', otros.filter(m => new Date(m.aprobado || m.creado) > semana).length, 'últimos 7 días')}
      ${cifra('Han entrado esta semana', otros.filter(m => m.ultimo && new Date(m.ultimo) > semana).length, 'personas distintas, sin contarte a ti')}
      ${cifra('Entradas en 30 días', otros.reduce((n, m) => n + m.entradas, 0), 'sin contarte a ti')}</div>
      <p class="muted">${desde ? `Las entradas y los apartados se cuentan desde el ${fecha(desde)}.` : 'Las entradas y los apartados se empiezan a contar ahora.'}</p>
      <h2>Miembros (${dentro.length})</h2><p class="muted">Pulsa un título para ordenar. Pulsa otra vez para darle la vuelta.</p><div class="tabla"><table id="altas"></table></div>
      <h2>Qué miran los miembros</h2><p class="muted">Veces que se abre cada apartado en los últimos 30 días, sin contarte a ti. No se guarda qué persona ni qué documento mira cada uno.</p>
      ${barras.map(([k, n]) => `<div class="uso"><span>${VISTA[k] || E(k)}</span><i><i style="width:${n / tope * 100}%"></i></i><b>${n}</b></div>`).join('') || '<p>Todavía no hay datos. Aparecerán cuando entren los demás.</p>'}
      <h2>Aún no tienen cuenta</h2><details><summary>Llevan el apellido Capablanca y no consta que hayan fallecido (${sin.length})</summary><p class="muted">Quien se une a su sitio del árbol desaparece solo de esta lista.</p><ul>${sin.map(p => `<li>${E(p.nombre)}${ano(p) < 9999 ? ` <span class="muted">(${ano(p)})</span>` : ''}</li>`).join('')}</ul></details></div>`;
    tabla();
    $('#sal').onclick = salir;
    $('#altas').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; const c = +b.dataset.c; dir = c === col ? -dir : c === 1 || c === 4 ? 1 : -1; col = c; tabla(); $(`[data-c="${c}"]`).focus(); };
  }

  /* ---- El sitio privado: se descarga después de entrar y sustituye a esta página ---- */
  async function sitio() {
    // El árbol se abre como lo ve la familia, también para Miguel. Si él quiere, lo cambia a «ver a todos» y se recuerda en su aparato.
    const todos = yo.admin && localStorage.getItem('capablanca-todos') === '1';
    let [filas, cambios, familia, permisos, pend, todas, hijos, mias] = await Promise.all([
      pide(db.from('contenido').select('clave,texto')), pide(db.rpc('cambios')),
      pide(db.rpc('mi_familia')), pide(db.rpc('con_permiso')),
      yo.admin ? Promise.all([
        pide(db.from('miembros').select('id').eq('estado', 'pendiente')), pide(db.from('propuestas').select('id').eq('estado', 'pendiente'))
      ]).then(a => a[0].length + a[1].length) : 0,
      yo.admin ? pide(db.from('personas').select('*')) : null,
      // Si la base de datos todavía no tiene esta función (texto 4), se sigue sin ella.
      pide(db.rpc('mi_descendencia')).catch(() => null),
      yo.id ? pide(db.from('propuestas').select('*').eq('autor', yo.id).order('id')).then(l => { propias = l; return l.filter(p => p.campo === 'hijo' || p.campo === 'conyuge' && p.dato.id); }) : []
    ]);
    if (previa) {
      const arbol = yo.persona ? await pide(db.from('personas').select('*')) : [];
      familia = familiaDe(yo.persona, arbol, cambios); hijos = descienden(yo.persona, arbol);
    }
    const C = Object.fromEntries(filas.map(f => [f.clave, f.texto]));
    if (!C.sitio) { if (yo.admin) return revisar(); app.innerHTML = '<p class="espera">El sitio todavía se está preparando.</p>'; return; }
    // Miguel tiene siempre la lista entera para las fichas; en el árbol, los vivos sin permiso solo salen si él lo pide.
    window.CAPA = capa(C, cambios, familia, permisos, todos ? todas : null, hijos, mias);
    if (yo.admin) Object.assign(window.CAPA, { lista: todas, ve: todos ? 'todos' : 'familia', cambia: v => { localStorage.setItem('capablanca-todos', v === 'todos' ? '1' : '0'); location.reload(); } });
    const nav = previa ? `<a href="?v=mias&como=${E(como)}">Mis propuestas</a></nav>` : (yo.admin ? `<a href="?v=revisar">Administrar${pend ? ` (${pend})` : ''}</a><a href="?v=uso">Uso de la web</a>` : '') + '<a href="?v=mias">Mis propuestas</a><a href="?v=salir">Salir</a></nav>';
    const html = C.sitio.replace('<script src="datos/mapa.js"></script>', () => `<script>${C['mapa.js']}</script>`).replace('</nav>', () => nav).replace('</body>', () => (previa ? '<div style="height:70px"></div>' : '') + franja() + '</body>');
    document.open(); document.write(html); document.close();
    // Después de abrirse el sitio: abrirlo borra lo que estuviera escuchando antes.
    const mira = () => setTimeout(() => apunta(apartado()), 300);
    mira(); addEventListener('hashchange', mira);
  }

  // Los descendientes de una persona, con su camino por padre y madre.
  function descienden(id, arbol) {
    const r = [], sube = [id];
    while (sube.length) { const k = sube.shift(); for (const p of arbol) if ((p.padre === k || p.madre === k) && !r.includes(p)) { r.push(p); sube.push(p.id); } }
    return r;
  }

  function capa(C, cambios, familia, permisos, todas, hijos, mias) {
    const envia = p => pide(db.from('propuestas').insert(p));
    const nodos = r => [r, ...(r.c || []).flatMap(nodos)];
    const llano = t => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
    const ano = t => (/\d{4}/.exec(t || '') || [''])[0];
    let mio, I, raiz;
    // Familia directa: antepasados, descendientes y cónyuge de quien entra. Solo ellos modifican una ficha; Miguel, todas.
    let directos;
    const directo = id => {
      if (yo.admin && !previa) return true;
      if (!yo.persona) return false;
      if (!directos) {
        const F = JSON.parse(C['familias.json']).f; directos = new Set([yo.persona]);
        const anda = (de, sigue) => { const v = [de]; while (v.length) for (const x of sigue(v.pop())) if (x && !directos.has(x)) { directos.add(x); v.push(x); } };
        anda(yo.persona, k => F.filter(f => f[2].includes(k)).flatMap(f => f.slice(0, 2)));
        anda(yo.persona, k => F.filter(f => f[0] === k || f[1] === k).flatMap(f => f[2]));
        for (const f of F) if (f[0] === yo.persona || f[1] === yo.persona) directos.add(f[0]).add(f[1]);
        (hijos || []).forEach(h => directos.add(h.id));
      }
      // Los añadidos en la web cuelgan de su padre o su madre: valen si se llega a uno mismo o a un descendiente.
      for (let k = id; k; k = /^P\d/.test(k) ? [...(I?.values() || [])].find(r => r.c?.some(h => h.i === k))?.i : null) if (directos.has(k) && (k === id || k === yo.persona || !familia.some(f => f.id === k))) return true;
      return false;
    };
    const cambio = (id, k) => { const c = cambios.filter(c => c.ref === id && (TEMA[k] ? c.dato.t === k : c.campo === k)).pop(); return c && { ...c.dato, autor: c.autor, propio: c.propio }; };
    const ANIO = t => /^\d{1,2} de [a-z]+ de \d{4}$/i.test(t || '') ? ano(t) : t;
    const cuelga = (r, h, vive) => { (r.c ||= []).push(h); if (vive && r.v) r.v--; I.set(h.i, h); return h; };
    // Un hijo propuesto o aprobado. Si ya está en el árbol, es el mismo y no se repite.
    const pon = ({ id, ref, dato }, pend) => {
      const r = I.get(ref); if (!r) return false;
      const k = 'P' + id, ya = I.get(dato.id) || (r.c || []).find(h => h.n && llano(h.n) === llano(dato.n));
      const h = ya || cuelga(r, { i: k, n: dato.n, b: dato.vive ? ano(dato.b) : dato.b || '', d: dato.d || '', f: dato.f ? 1 : 0 }, dato.vive);
      if (h.x) { h.n = dato.n; h.b = h.d = ''; delete h.x; }
      I.set(k, h);
      if (pend) { h.pend = 1; if (!ya) h.solo = 1; } else { h.pend = h.solo = h.adm = 0; if (dato.vive) h.l = 1; }
      if (mias.some(m => m.id === id)) h.pid = id;
      return true;
    };
    return {
      directo, cambio, hijos, fechas: () => cambios.filter(c => c.campo === 'nace' || c.campo === 'muere').map(c => [c.ref, c.campo === 'nace' ? c.dato.v : '', c.campo === 'muere' ? c.dato.v : '']),
      familia, todas, nombre: yo.nombre, previa, casados: [],
      lee: async f => JSON.parse(C[f]),
      // Lo aprobado se aplica sobre el árbol cada vez que se abre: retirarlo lo deshace.
      aplica(arbol) {
        raiz = arbol; I = new Map(nodos(arbol).map(r => [r.i, r]));
        // Quien ha dado permiso cuelga de su antepasado más cercano; los de en medio que no lo han dado van sin nombre.
        const une = p => {
          const c = p.camino || [], a = c.find(x => I.has(x.i)); if (!a || I.has(p.id)) return;
          let r = I.get(a.i);
          for (let k = a.via.length - 1; k > 0; k--) r = cuelga(r, { i: c.find(x => x.via === a.via.slice(0, k)).i, x: 1, c: [] }, true);
          cuelga(r, { i: p.id, n: p.nombre, b: '', d: '', f: p.mujer ? 1 : 0, l: 1 }, true);
        };
        permisos.forEach(une);
        if (todas) {
          const H = new Map(), P = new Map(todas.map(p => [p.id, p]));
          for (const p of todas) for (const k of [p.padre, p.madre]) if (k) H.set(k, [...(H.get(k) || []), p]);
          const baja = r => {
            for (const p of H.get(r.i) || []) {
              const ya = I.get(p.id), otro = P.get(p.padre === r.i ? p.madre : p.padre);
              const d = { i: p.id, n: p.nombre, b: ano(p.nace), d: ano(p.muere), f: p.mujer ? 1 : 0, m: otro?.nombre, adm: 1 };
              if (!ya) cuelga(r, d, p.vive); else if (ya.x) { Object.assign(ya, d); delete ya.x; } else if (ya.l && !ya.b) { ya.b = d.b; ya.m ||= d.m; }
            }
            r.c?.sort((a, b) => (+ano(a.b) || 9999) - (+ano(b.b) || 9999));
            r.c?.forEach(baja);
          };
          baja(arbol);
        }
        // Quien entra se ve siempre a sí mismo y a los suyos en su sitio, aunque los demás todavía no los vean.
        const casa = familia.filter(f => f.nombre), via = new Map(casa.map(f => [f.via, f]));
        const pone = (r, f) => {
          const otro = via.get(f.via + (r.f ? 'P' : 'M'));
          return { i: f.id, n: f.nombre, b: ano(f.nace), d: ano(f.muere), f: f.mujer ? 1 : 0, m: otro?.nombre, solo: 1, yo: f.via ? 0 : 1 };
        };
        const base = familia.filter(f => f.via && I.has(f.id)).sort((a, b) => a.via.length - b.via.length)[0];
        if (base && casa.length) {
          let r = I.get(base.id);
          for (let k = base.via.length - 1; k >= 0; k--) {
            const v = base.via.slice(0, k), f = via.get(v), id = familia.find(x => x.via === v).id, ya = I.get(id);
            if (!ya) {
              const de = (r.c ||= []); r = cuelga(r, f ? pone(r, f) : { i: id, x: 1, c: [] }, true);
              // Entre sus hermanos, en su lugar por fecha de nacimiento.
              const j = r.b ? de.findIndex(h => h !== r && +ano(h.b) > +r.b) : -1;
              if (j >= 0) de.splice(j, 0, de.pop());
            }
            else { if (ya.x && f) { Object.assign(ya, pone(r, f)); delete ya.x; } r = ya; }
          }
        }
        mio = familia.length && I.get(familia[0].id);
        if (mio) Object.assign(mio, { yo: 1, adm: 0, solo: yo.permiso ? 0 : 1, b: mio.b || ano(familia[0].nace), m: mio.m || via.get(base?.via.endsWith('M') ? 'P' : 'M')?.nombre });
        // Sus hijos y nietos que ya están en el árbol: los ve aunque vivan.
        if (mio && hijos && !todas) for (const p of hijos) {
          const r = [p.padre, p.madre].map(k => I.get(k)).find(Boolean), ya = I.get(p.id); if (!r) continue;
          const d = { i: p.id, n: p.nombre, b: ano(p.nace), d: ano(p.muere), f: p.mujer ? 1 : 0, solo: 1 };
          if (!ya) cuelga(r, d, p.vive); else if (ya.x) { Object.assign(ya, d); delete ya.x; }
        }
        // Un nieto puede haberse aprobado antes que su padre: se repasan mientras se vaya encontrando sitio.
        for (let q = cambios.filter(c => c.campo === 'hijo'), n = -1; q.length && q.length !== n;) { n = q.length; q = q.filter(c => !pon(c)); }
        for (const p of mias) if (p.estado === 'pendiente' && p.campo === 'hijo') pon(p, true);
        // Lo que no es de Miguel se marca (r.ap): qué dato es, quién lo aporta y qué ponía Miguel. Una nota no cambia ningún dato y ya va firmada.
        const suyo = new Map();
        const apunta = (r, c, antes) => {
          if (!suyo.has(r)) suyo.set(r, {});
          const s = suyo.get(r), k = c.campo, suma = k === 'conyuge' || k === 'hijo'; if (!suma && !(k in s)) s[k] = antes;
          if (!suma) r.ap = (r.ap || []).filter(a => a.campo !== k);
          if (c.propio === false) (r.ap ||= []).push({ campo: k, v: c.dato.v || '', antes: s[k] || '', de: c.autor || 'un miembro de la familia', el: c.cuando ? fecha(c.cuando) : '' });
          else if (!suma) s[k] = c.dato.v;
          if (!r.ap?.length) delete r.ap;
        };
        for (const c of cambios) {
          const { id, ref, campo, dato } = c, r = I.get(campo === 'ficha' ? dato.ancla : ref); if (!r) continue;
          if (campo === 'hijo') { const h = I.get('P' + id); if (h?.i === 'P' + id) apunta(h, c); }
          else if (campo !== 'nota' && campo !== 'ficha' && !(campo === 'conyuge' && dato.id)) apunta(r, c, { nombre: r.n, nace: r.b, muere: r.d, oficio: r.o }[campo]);
          if (campo === 'nombre') r.n = dato.v;
          // Las fechas de quien vive solo se enseñan a su familia directa.
          if (campo === 'nace' && (!(r.l || r.solo || r.yo || r.adm) || directo(ref))) r.b = ANIO(dato.v);
          if (campo === 'muere') r.d = ANIO(dato.v);
          if (campo === 'oficio') r.o = r.of = dato.v;
          // Un cónyuge que ya está en el árbol y vive: su marido o su mujer ha dado el permiso en su nombre.
          if (campo === 'conyuge') { if (dato.id) this.casados.push(dato); else (r.u ||= []).push(dato.v); }
          if (campo === 'ficha') {
            let p = r;
            dato.medio.forEach((m, k) => p = cuelga(p, m.vive ? { i: `P${id}-${k}`, x: 1, c: [] } : { i: `P${id}-${k}`, n: m.n, b: '', d: '', f: m.f }, m.vive));
            cuelga(p, { i: 'P' + id, n: dato.n, b: '', d: '' }, true);
          }
        }
      },
      // «Tus hijos y nietos», en la página «Tú»: se añaden aquí mismo. Los de Miguel no esperan revisión; los demás, sí.
      async tuyos() {
        const caja = document.getElementById('tuyos'); caja.hidden = !mio; if (!mio) return;
        const lista = document.getElementById('t-lista');
        const como = h => h.pend ? 'Pendiente de que Miguel lo apruebe. De momento solo lo ves tú.' : h.d ? '' : h.l ? 'La familia ve su nombre.' : `Solo ${h.f ? 'la' : 'lo'} ves tú.`;
        const fila = h => `<li><b>${E(h.n)}</b> <span class="y">${E([h.b, h.d].filter(Boolean).join(' – '))}</span><span class="es">${como(h)}</span>
          <div class="ac" data-i="${E(h.i)}">${!h.pend && !h.d && !h.l ? `<button type="button" data-h="ver">Que la familia ${h.f ? 'la' : 'lo'} vea</button>` : ''}<button type="button" data-h="mas">Añadir un hijo ${h.f ? 'de ella' : 'de él'}</button>${h.pid && yo.admin ? `<button type="button" data-h="quita">${/^P\d/.test(h.i) ? 'Quitar' : 'Volver a ocultar'}</button>` : ''}</div>${rama(h)}</li>`;
        const rama = r => r.c?.length ? `<ul>${r.c.map(h => h.x ? `<li><span class="es">Familiar sin nombrar</span>${rama(h)}</li>` : fila(h)).join('')}</ul>` : '';
        document.getElementById('t-aviso').hidden = yo.permiso; document.getElementById('t-pide').hidden = yo.admin;
        const F = JSON.parse(C['familias.json']), suyos = [...new Set(F.f.filter(x => x.slice(0, 2).includes(mio.i)).flatMap(x => x.slice(0, 2)))].filter(x => x && x !== mio.i && F.q[x] === 0);
        // El nombre de quien vive no viene en el árbol: Miguel lo lee de su lista; los demás lo escriben.
        const sabe = yo.admin ? await Promise.all(suyos.map(x => pide(db.from('personas').select('*').eq('id', x).maybeSingle()).catch(() => null))) : [];
        const parejas = suyos.map((x, k) => ({ id: x, p: sabe[k], si: this.casados.find(d => d.id === x), pen: mias.find(m => m.campo === 'conyuge' && m.dato.id === x && m.estado === 'pendiente'), mia: mias.find(m => m.campo === 'conyuge' && m.dato.id === x && m.estado === 'aprobada') }));
        const pareja = c => `<li><b>${E(c.si?.v || c.pen?.dato.v || c.p?.nombre || 'Tu cónyuge')}</b><span class="es">${c.si ? '<b class="sello bien">✓ La familia ve su nombre</b>' : c.pen ? 'Pendiente de que Miguel lo apruebe.' : '<b class="sello falta">Falta su permiso</b> La familia no ve su nombre.'}</span>
          <div class="ac" data-c="${E(c.id)}">${c.si || c.pen ? '' : '<button type="button" class="perm" data-h="cver">Dar permiso en su nombre</button>'}${c.mia && yo.admin ? '<button type="button" data-h="cquita">Volver a ocultar</button>' : ''}</div></li>`;
        lista.innerHTML = `${parejas.length ? `<h3>Tu cónyuge</h3><ul>${parejas.map(pareja).join('')}</ul><h3>Tus hijos y nietos</h3>` : ''}${rama(mio) || '<p>Todavía no hay ninguno.</p>'}<div class="ac" data-i="${E(mio.i)}"><button type="button" class="perm" data-h="mas">Añadir un hijo o una hija</button></div>`;
        const permiso = 'Tengo su permiso para que la familia vea su nombre. Si es menor de edad, el de sus padres.';
        const guarda = async (f, p) => {
          const est = f.querySelector('.est'), b = f.querySelector('.si');
          if (previa) { est.textContent = 'Vista previa: no se ha guardado nada.'; return; }
          b.disabled = true; est.textContent = 'Guardando…';
          try {
            const { id } = await pide(db.from('propuestas').insert(p).select('id').single());
            if (yo.admin) await pide(db.from('propuestas').update({ estado: 'aprobada', revisado: new Date().toISOString() }).eq('id', id).select('id'));
            const h = { ...p, id, estado: yo.admin ? 'aprobada' : 'pendiente' }; mias.push(h); pon(h, !yo.admin);
            this.refresca(raiz); this.tuyos();
          } catch (x) { console.error(x); est.textContent = 'No se ha podido guardar. Vuelve a intentarlo.'; b.disabled = false; }
        };
        lista.onclick = async e => {
          const b = e.target.closest('[data-h]'); if (!b) return;
          const ac = b.closest('.ac'), h = I.get(ac.dataset.i), que = b.dataset.h;
          lista.querySelector('form')?.remove();
          const c = parejas.find(x => x.id === ac.dataset.c);
          if (c) {
            const hecho = () => { location.hash = 'tuyos'; location.reload(); };
            const pasa = (id, estado) => pide(db.from('propuestas').update({ estado, revisado: new Date().toISOString() }).eq('id', id).select('id'));
            if (que === 'cquita') { if (previa) return; b.disabled = true; try { await pasa(c.mia.id, 'rechazada'); hecho(); } catch (x) { console.error(x); b.disabled = false; b.textContent = 'No se ha podido ocultar'; } return; }
            const f = document.createElement('form');
            f.innerHTML = `<label>Nombre y apellidos<input name="n" required minlength="2" maxlength="120" value="${E(c.p?.nombre || '')}"></label>
              <label>Año de nacimiento, si quiere que se vea<input name="b" inputmode="numeric" pattern="\\d{4}" maxlength="4" value="${E(ano(c.p?.nace))}"></label>
              <label class="ok pe"><input type="checkbox" name="p" required> <span>Tengo su permiso para que la familia vea su nombre.</span></label>
              <button class="perm si">${yo.admin ? 'Guardar' : 'Enviar a Miguel'}</button> <button type="button" class="no">Cancelar</button><p class="est" role="status"></p>`;
            ac.after(f); f.n.focus(); f.querySelector('.no').onclick = () => f.remove();
            f.onsubmit = async ev => {
              ev.preventDefault(); const est = f.querySelector('.est'), g = f.querySelector('.si');
              if (previa) { est.textContent = 'Vista previa: no se ha guardado nada.'; return; }
              g.disabled = true; est.textContent = 'Guardando…';
              try {
                const { id } = await pide(db.from('propuestas').insert({ ref: mio.i, sobre: `Cónyuge de ${mio.n}`.slice(0, 300), campo: 'conyuge', dato: { v: f.n.value.trim(), b: f.b.value, id: c.id, f: c.p?.mujer ? 1 : 0, vive: true, tuyo: 1 }, fuente: 'Es su cónyuge y dice tener su permiso', archivos: [] }).select('id').single());
                if (yo.admin) await pasa(id, 'aprobada');
                hecho();
              } catch (x) { console.error(x); est.textContent = 'No se ha podido guardar. Vuelve a intentarlo.'; g.disabled = false; }
            };
            return;
          }
          if (que === 'quita') {
            if (previa) return;
            b.disabled = true;
            try {
              await pide(db.from('propuestas').update({ estado: 'rechazada', revisado: new Date().toISOString() }).eq('id', h.pid).select('id'));
              location.hash = 'tuyos'; location.reload();
            } catch (x) { console.error(x); b.disabled = false; b.textContent = 'No se ha podido quitar'; }
            return;
          }
          const f = document.createElement('form'), nuevo = que === 'mas';
          f.innerHTML = `${nuevo ? `<label>Nombre y apellidos<input name="n" required minlength="2" maxlength="120"></label>
            <label>Es<select name="f"><option value="">${h === mio ? 'Mi hijo' : 'Un hijo'}</option><option value="1">${h === mio ? 'Mi hija' : 'Una hija'}</option></select></label>
            <label>¿Vive?<select name="v"><option value="1">Sí</option><option value="">Ha fallecido</option></select></label>
            <label>Año de nacimiento, si quieres que se vea<input name="b" inputmode="numeric" pattern="\\d{4}" maxlength="4" placeholder="Por ejemplo, 1985"></label>
            <label class="mu" hidden>Año de la muerte<input name="d" inputmode="numeric" pattern="\\d{4}" maxlength="4"></label>` : ''}
            <label class="ok pe"><input type="checkbox" name="p" required> <span>${permiso}</span></label>
            <button class="perm si">${yo.admin ? 'Guardar' : 'Enviar a Miguel'}</button> <button type="button" class="no">Cancelar</button><p class="est" role="status"></p>`;
          ac.after(f); (f.n || f.p).focus();
          f.querySelector('.no').onclick = () => f.remove();
          if (nuevo) f.v.onchange = () => { const v = !!f.v.value; f.querySelector('.mu').hidden = v; f.querySelector('.pe').hidden = !v; f.p.required = v; };
          f.onsubmit = ev => {
            ev.preventDefault();
            const padre = nuevo ? h : [...I.values()].find(r => r.c?.includes(h)), vive = !nuevo || !!f.v.value;
            const dato = nuevo ? { n: f.n.value.trim(), b: f.b.value, d: vive ? '' : f.d.value, f: f.f.value ? 1 : 0, vive, tuyo: 1 } : { id: h.i, n: h.n, b: '', d: '', f: h.f ? 1 : 0, vive, tuyo: 1 };
            guarda(f, { ref: padre.i, sobre: `Hijo o hija de ${padre.n}`.slice(0, 300), campo: 'hijo', dato, fuente: 'Es de su familia', archivos: [] });
          };
        };
      },
      // «Modificar esta ficha»: sale con lo que hay y manda solo lo que se cambie, un cambio por dato.
      modifica(caja, id, nombre, d) {
        const pend = propias.filter(p => p.ref === id && p.estado === 'pendiente');
        const espera = pend.length ? `<p><b class="sello falta">Pendiente de que Miguel lo apruebe</b><br>${pend.map(p => `${E(asunto(p))}: ${E([p.dato.v || p.dato.n, p.dato.l].filter(Boolean).join('. ')).slice(0, 300)}`).join('<br>')}</p>` : '';
        if (!directo(id)) { caja.innerHTML = `${espera}<p class="muted">Esta ficha la modifican sus familiares directos: antepasados, descendientes y cónyuge. Si sabes algo de esta persona, cuéntalo más abajo.</p>`; return; }
        const campos = [['nombre', 'Nombre y apellidos', d.nombre], ['nace', 'Fecha de nacimiento', d.nace, 'Lugar de nacimiento', d.naceL], ...(d.vive ? [] : [['muere', 'Fecha de la muerte', d.muere, 'Lugar de la muerte', d.muereL]]),
          ['boda', 'Su boda: fecha, lugar y con quién', d.boda || d.bodas.map(m => m.slice(1).filter(Boolean).join('. ')).join('; ')], ['oficio', 'A qué se dedicó', d.oficio || d.oficios.map(o => o.filter(Boolean).join(', ')).join('; ')],
          ['estudios', 'Sus estudios', d.estudios || d.estu.map(o => o.filter(Boolean).join(', ')).join('; ')], ['vida', 'Su vida: lo que quieras contar', d.vida]];
        const largo = { boda: 2, oficio: 2, estudios: 2, vida: 6 }, uno = (k, t, v, m) => `<label for="m-${k}">${t}</label>${largo[k] ? `<textarea id="m-${k}" rows="${largo[k]}" maxlength="8000">${E(v)}</textarea>` : `<input id="m-${k}" maxlength="${m}" value="${E(v)}">`}`;
        caja.innerHTML = `${espera}<details class="grupo prop"><summary>Modificar ${id === yo.persona ? 'tu' : 'esta'} ficha</summary><p>${yo.admin ? 'Lo que cambies aquí se guarda al momento.' : 'Cambia solo lo que haga falta. Miguel lo revisa antes de que se vea.'}${d.vive ? ' Las fechas y la boda de quien vive solo las ve su familia directa.' : ''}</p>
          <form>${campos.map(([k, t, v, tl, l]) => uno(k, t, v, 300) + (tl ? uno(k + '-l', tl, l, 300) : '')).join('')}
          <label for="m-fue">Cómo lo sabes</label><input id="m-fue" maxlength="2000" placeholder="Una partida, una carta, lo contaba mi abuela">
          <p style="margin-top:16px"><button class="bt">${yo.admin ? 'Guardar' : 'Enviar a Miguel'}</button></p><p id="m-est" role="status"></p></form></details>`;
        const f = caja.querySelector('form'), val = k => f.querySelector('#m-' + k).value.trim(), est = f.querySelector('#m-est');
        f.onsubmit = async e => {
          e.preventDefault();
          const nuevos = [];
          for (const [k, , v, tl, l] of campos) {
            const a = val(k), b = tl ? val(k + '-l') : '';
            if (a === (v || '').trim() && b === (l || '').trim()) continue;
            if (!a && !(tl && b)) { est.textContent = 'Una casilla no se puede dejar vacía. Si un dato sobra, pídele a Miguel que lo quite.'; f.querySelector('#m-' + k).focus(); return; }
            nuevos.push({ ref: id, sobre: nombre.slice(0, 300), campo: TEMA[k] ? 'nota' : k, dato: { v: a || v || '', ...(tl ? { l: b } : {}), ...(TEMA[k] ? { t: k } : {}) }, fuente: val('fue'), archivos: [] });
          }
          if (!nuevos.length) { est.textContent = 'No has cambiado nada.'; return; }
          if (previa) { est.textContent = 'Vista previa: aquí se guardaría el cambio. No se ha guardado nada.'; return; }
          const b = f.querySelector('button'); b.disabled = true; est.textContent = 'Guardando…';
          try {
            const filas = await pide(db.from('propuestas').insert(nuevos).select('*'));
            if (yo.admin) await pide(db.from('propuestas').update({ estado: 'aprobada', revisado: new Date().toISOString() }).in('id', filas.map(p => p.id)).select('id'));
            if (yo.admin) return location.reload();
            propias.push(...filas); this.modifica(caja, id, nombre, d);
            caja.insertAdjacentHTML('afterbegin', '<p role="status"><b class="sello bien">✓ Enviado a Miguel</b></p>');
          } catch (x) { console.error(x); est.textContent = 'No se ha podido guardar. Lo que has escrito sigue aquí: vuelve a intentarlo.'; b.disabled = false; }
        };
      },
      formulario: () => `<div id="notas"></div><details class="grupo prop" id="prop"><summary>Contar algo o aportar un documento</summary><p>Cualquiera de la familia puede hacerlo. Miguel lo revisa antes de que aparezca en el sitio.</p><p id="p-lim">${LIMITE}</p><form id="p-f"></form></details>`,
      propone(de, id) {
        const doc = id.startsWith('doc '), q = s => document.querySelector(s);
        const notas = cambios.filter(c => c.ref === id && c.campo === 'nota' && !c.dato.t);
        q('#notas').innerHTML = notas.length ? `<h2>Lo que cuenta la familia</h2>${notas.map(n => `<blockquote><p>${E(n.dato.v)}</p><p class="muted">${E(n.autor)}</p></blockquote>`).join('')}` : '';
        const f = q('#p-f'), suyo = !doc && I.has(id) && directo(id), op = suyo ? ['nota', 'conyuge', 'hijo'] : ['nota'];
        if (suyo) q('#prop summary').textContent = 'Añadir familiares, recuerdos o documentos';
        q('#p-lim').hidden = !suyo;
        f.innerHTML = `${!suyo ? '<input type="hidden" id="p-que" value="nota">' : `<label for="p-que">Qué quieres hacer</label><select id="p-que">${op.map(k => `<option value="${k}">${CAMPO[k]}</option>`).join('')}</select>`}<div id="p-c"></div>
          <label for="p-fue">Cómo lo sabes</label><input id="p-fue" maxlength="2000" placeholder="Una partida, una carta, lo contaba mi abuela">${yo.admin ? '' : '<p class="muted">Si Miguel lo aprueba, la familia verá que lo has aportado tú.</p>'}
          <label for="p-arc">Fotos o documentos, si tienes</label><input id="p-arc" type="file" multiple accept="image/jpeg,image/png,image/heic,image/webp,application/pdf">
          <p style="margin-top:16px"><button class="bt">Enviar para revisar</button></p><p class="muted" id="p-est" role="status"></p>`;
        const campos = () => {
          const k = q('#p-que').value;
          q('#p-c').innerHTML = `<label for="p-v">${PISTA[k]}</label>${k === 'nota' ? '<textarea id="p-v" rows="5" maxlength="8000" required></textarea>' : '<input id="p-v" maxlength="300" required>'}` + (k === 'hijo' ? `<label for="p-g">Es</label><select id="p-g"><option value="">Un hijo</option><option value="1">Una hija</option></select>
            <label for="p-b">Fecha y lugar de nacimiento</label><input id="p-b" maxlength="200"><label for="p-d">Fecha y lugar de la muerte</label><input id="p-d" maxlength="200">
            <label for="p-viv">¿Vive?</label><select id="p-viv" required><option value="">Elige</option><option value="no">Ha fallecido</option><option value="yo">Soy yo, y doy permiso para salir con mi nombre</option></select>
            <p class="muted">Si vive y no eres tú, pídele que entre y se añada: a quien vive no se le nombra sin su permiso.</p>` : '');
        };
        campos(); if (suyo) q('#p-que').onchange = campos;
        f.onsubmit = async e => {
          e.preventDefault();
          const campo = q('#p-que').value, v = q('#p-v').value.trim(), est = q('#p-est'), b = q('#p-f button');
          const dato = campo === 'hijo' ? { n: v, b: q('#p-b').value.trim(), d: q('#p-d').value.trim(), f: q('#p-g').value ? 1 : 0, vive: q('#p-viv').value === 'yo' } : { v };
          const lista = [...q('#p-arc').files];
          if (lista.length > 10 || lista.some(a => a.size > 10485760)) { est.textContent = 'Como máximo diez archivos, de 10 MB cada uno.'; return; }
          if (previa) { est.textContent = 'Vista previa: aquí esa persona te enviaría su propuesta. No se ha enviado nada.'; return; }
          b.disabled = true; est.textContent = 'Enviando…';
          try {
            const archivos = [];
            for (const a of lista) {
              const ruta = `${yo.id}/${crypto.randomUUID()}.${(a.name.match(/\.(\w{1,5})$/) || [0, 'dat'])[1].toLowerCase()}`;
              await pide(db.storage.from('aportes').upload(ruta, a)); archivos.push(ruta);
            }
            await envia({ ref: id, sobre: de.slice(0, 300), campo, dato, fuente: q('#p-fue').value.trim(), archivos });
            f.reset(); campos(); est.textContent = 'Enviado. Miguel lo revisará. Puedes seguirlo en «Mis propuestas».';
          } catch (x) { console.error(x); est.textContent = 'No se ha podido enviar. Lo que has escrito sigue aquí: vuelve a intentarlo.'; }
          b.disabled = false;
        };
      },
      // Permiso para salir con nombre en el árbol que ven todos: se guarda al marcarlo y se puede quitar.
      portada() {
        const q = i => document.getElementById(i), si = q('acepto'), est = q('fest');
        q('fdice').innerHTML = '<p>A tus padres y abuelos que viven solo los ves tú, porque son tu familia. En el árbol común, quien vive sale sin nombre mientras no lo permita. Tú te ves siempre en tu sitio, pero los demás solo te ven si marcas la casilla.</p>';
        q('envia').hidden = q('copia').hidden = true; est.textContent = '';
        si.nextElementSibling.textContent = 'Que los demás miembros vean mi nombre en el árbol. Puedo quitarlo cuando quiera.';
        si.checked = yo.permiso;
        si.onchange = async () => {
          if (previa) { est.textContent = 'Vista previa: el permiso solo lo da cada uno. No se ha cambiado nada.'; si.checked = yo.permiso; return; }
          si.disabled = true; est.textContent = 'Guardando…';
          try { await pide(db.rpc('dar_permiso', { si: si.checked })); yo.permiso = si.checked; if (mio) mio.solo = si.checked ? 0 : 1; est.textContent = si.checked ? 'Guardado. La familia ya te ve en el árbol.' : 'Guardado. Los demás ya no ven tu nombre.'; }
          catch (x) { console.error(x); si.checked = !si.checked; est.textContent = 'No se ha podido guardar. Vuelve a intentarlo.'; }
          si.disabled = false;
        };
      }
    };
  }

  async function inicio() {
    try {
      const { data: { session } } = await db.auth.getSession();
      if (vista === 'salir') { if (session) return salir(); location.replace('./'); return; }
      if (!session) return puerta(false);
      yo = await pide(db.from('miembros').select('*').eq('id', session.user.id).maybeSingle());
      if (!yo) return salir();
      if (como && yo.admin) { await ponerse(); if (como === 'puerta') return puerta(false); }
      if (yo.estado !== 'aprobado') return espera();
      const dicho = session.user.user_metadata?.permiso;
      if (!previa && yo.persona && !yo.permiso && dicho === 'si') await guardaPermiso(true);
      if (vista === 'mias') { apunta('mias'); return await mias(); }
      if (vista === 'revisar' && yo.admin) return await revisar();
      if (vista === 'uso' && yo.admin) return await uso();
      if (!previa && yo.persona && !yo.permiso && !dicho) return decide();
      await sitio();
    } catch (e) {
      console.error(e);
      app.innerHTML = '<p class="espera">No se ha podido abrir. Comprueba la conexión y vuelve a cargar la página.</p>';
    }
  }
  inicio();
})();
