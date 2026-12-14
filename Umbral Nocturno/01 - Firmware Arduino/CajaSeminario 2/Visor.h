#pragma once
const char PAGINA[] PROGMEM = R"HTML(
<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cámara de la caja</title><style>
body{font:16px system-ui,sans-serif;max-width:48rem;margin:auto;padding:1rem;background:#f4f4ee;color:#19372f}
[hidden]{display:none!important}img{width:100%;max-width:640px;display:block;border-radius:6px}a{color:#14564a} li{margin:.6rem 0}button{margin-left:1rem}
</style><h1>Cámara de la caja</h1><div id="estado" role="status">Conectando…</div>
<h2>En vivo</h2><img id="video" alt="Esperando imagen de la cámara" hidden>
<h2>Última tarjeta</h2><img id="tarjeta" alt="Última tarjeta fotografiada" hidden>
<a id="descarga" href="/ultima.jpg" download="ultima-tarjeta.jpg" hidden>Descargar última tarjeta</a>
<h2>Fotos guardadas</h2><ul id="lista"></ul>
<script>
const el=id=>document.getElementById(id);
let version='',archivoVersion='',ocupado=false;
async function cargarArchivo(){
 const r=await fetch('/archivo');if(!r.ok)throw Error();const ids=await r.json();
 el('lista').replaceChildren();
 for(const id of ids.sort((a,b)=>b-a)){
  const li=document.createElement('li'),a=document.createElement('a'),b=document.createElement('button');
  a.textContent='Tarjeta '+id+' · descargar';a.href='/foto?id='+id;a.download='tarjeta-'+id+'.jpg';
  b.textContent='Borrar';b.onclick=async()=>{if(!confirm('¿Borrar la foto '+id+' de la caja?'))return;
   const r=await fetch('/borrar?id='+id,{method:'POST',headers:{'X-Caja':'visor'}});
   if(r.ok)await cargarArchivo();else alert('No se pudo borrar.');};
  li.append(a,b);el('lista').append(li);
 }
 if(!ids.length)el('lista').textContent='Aún no hay fotos guardadas.';
}
async function ciclo(){
 try{const r=await fetch('/estado',{cache:'no-store'});if(!r.ok)throw Error();const s=await r.json();
 el('estado').textContent=(s.video?'Cámara conectada':'Esperando cámara USB')+' · '+s.mensaje;
 el('video').hidden=!s.video;
 if(s.video&&!ocupado){ocupado=true;const v=el('video');v.onload=v.onerror=()=>ocupado=false;v.src='/vivo.jpg?t='+Date.now();}
 if(s.foto!==version){version=s.foto;el('tarjeta').hidden=!s.foto;el('descarga').hidden=!s.foto;
  if(s.foto)el('tarjeta').src='/ultima.jpg?t='+Date.now();}
 if(s.archivo!==archivoVersion){await cargarArchivo();archivoVersion=s.archivo;}
 }catch(e){el('estado').textContent='Sin conexión con la caja';el('video').hidden=true;}
 setTimeout(ciclo,700);
}
ciclo();
</script></html>)HTML";
