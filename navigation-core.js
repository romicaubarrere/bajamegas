export const tools=[
 {id:'document',name:'Convertir documentos',category:'convert',group:'Convertir',detail:'PDF, EPUB, Word, Markdown, TXT y HTML',keywords:'convertir conversion formato docx libro'},
 {id:'merge',name:'Unir PDF',category:'pdf',group:'PDF',detail:'Varios PDF en un solo archivo',keywords:'juntar combinar fusionar'},
 {id:'split',name:'Dividir PDF',category:'pdf',group:'PDF',detail:'Separar en archivos independientes',keywords:'cortar partir separar'},
 {id:'edit',name:'Editar páginas',category:'pdf',group:'PDF',detail:'Extraer, rotar y reordenar páginas',keywords:'girar extraer ordenar invertir sacar'},
 {id:'compress',name:'Comprimir PDF',category:'pdf',group:'PDF',detail:'Reducir el peso del PDF',keywords:'achicar tamaño liviano optimizar'},
 {id:'images',name:'Imágenes a PDF',category:'pdf',group:'PDF',detail:'Fotos en un documento',keywords:'jpg jpeg png webp fotos'},
 {id:'raster',name:'PDF a imágenes',category:'pdf',group:'PDF',detail:'Cada página en JPG o PNG',keywords:'exportar fotos zip'},
 {id:'sign',name:'Firmar PDF',category:'pdf',group:'PDF',detail:'Dibujá o subí tu firma y ubicala',keywords:'firma contrato rubrica firmar'},
 {id:'forms',name:'Completar formulario PDF',category:'pdf',group:'PDF',detail:'Escribir y tildar en los campos',keywords:'rellenar llenar formulario campos planilla solicitud'},
 {id:'scan',name:'Escanear documento',category:'pdf',group:'PDF',detail:'Fotos de papeles a un PDF prolijo',keywords:'camara escaner foto papel recortar escanear'},
 {id:'protect',name:'Contraseña de PDF',category:'pdf',group:'PDF',detail:'Proteger o desbloquear un PDF',keywords:'clave proteger cifrar desbloquear quitar contraseña seguridad password'},
 {id:'numbers',name:'Numerar páginas',category:'pdf',group:'PDF',detail:'Agregar números de página',keywords:'paginar numeracion numero paginas'},
 {id:'watermark',name:'Marca de agua',category:'pdf',group:'PDF',detail:'Un texto sobre todas las páginas',keywords:'sello confidencial copia agua'},
 {id:'photo',name:'Comprimir fotos',category:'image',group:'Imágenes',detail:'Achicar el peso y el tamaño de imágenes',keywords:'reducir peso jpg png webp tamaño redimensionar foto imagen achicar comprimir'},
 {id:'heic',name:'HEIC a JPG',category:'image',group:'Imágenes',detail:'Fotos de iPhone en un formato compatible',keywords:'heif iphone convertir jpg png apple'},
 {id:'exif',name:'Quitar datos de fotos',category:'image',group:'Imágenes',detail:'Sacar ubicación, cámara y fecha',keywords:'exif metadatos ubicacion gps privacidad datos ocultos limpiar foto'},
 {id:'imgtext',name:'Texto de una foto',category:'image',group:'Imágenes',detail:'Copiar el texto de una imagen (OCR)',keywords:'ocr leer copiar texto captura imagen foto'},
 {id:'bg',name:'Quitar fondo',category:'image',group:'Imágenes',detail:'Fondo transparente o blanco',keywords:'recortar silueta png transparente remover borrar fondo'},
 {id:'speech',name:'Transcribir',category:'media',group:'Audio y video',detail:'Audio o video a texto y subtítulos',keywords:'transcripcion voz mp3 wav srt vtt'},
 {id:'video',name:'Comprimir video',category:'media',group:'Audio y video',detail:'Elegir cuánto pesa el video',keywords:'achicar mp4 mov webm tamaño'},
 {id:'audio',name:'Extraer audio',category:'media',group:'Audio y video',detail:'El sonido de un video en MP3',keywords:'mp3 musica sonido sacar audio video'},
 {id:'trim',name:'Recortar audio o video',category:'media',group:'Audio y video',detail:'Quedarte con un fragmento',keywords:'cortar fragmento recortar parte'},
 {id:'gif',name:'Video a GIF',category:'media',group:'Audio y video',detail:'Un fragmento como GIF animado',keywords:'animacion meme gif'},
 {id:'qr',name:'Crear código QR',category:'utils',group:'Utilidades',detail:'De un enlace, un texto o tu wifi',keywords:'qr codigo enlace link wifi'},
 {id:'zip',name:'Comprimir o abrir ZIP',category:'utils',group:'Utilidades',detail:'Juntar archivos en un ZIP o sacarlos',keywords:'zip descomprimir comprimir carpeta archivos extraer abrir'},
 {id:'kobo',name:'Enviar al Kobo',category:'reader',group:'Kobo',detail:'Guía para enviar desde el celular',keywords:'transferir lector epub bookdrop'}
];
export const normalize=text=>String(text).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function searchTools(query,translate=text=>text){const words=normalize(query).trim().split(/\s+/).filter(Boolean);return tools.filter(tool=>{const text=normalize(tool.name+' '+tool.group+' '+tool.detail+' '+tool.keywords+' '+translate(tool.name)+' '+translate(tool.group)+' '+translate(tool.detail));return words.every(word=>text.includes(word));});}
export function validFavorites(value){return Array.isArray(value)?[...new Set(value.filter(id=>tools.some(t=>t.id===id)))]:['document','speech','merge'];}
export const MAX_RECENTS=4;
export function validRecents(value){return Array.isArray(value)?[...new Set(value.filter(id=>tools.some(t=>t.id===id)))].slice(0,MAX_RECENTS):[];}
export function pushRecent(list,id){return validRecents([id,...list.filter(item=>item!==id)]);}
// Accesos rápidos: primero los favoritos, después los últimos usados que no sean favoritos.
export function quickTools(favorites,recents,limit=6){const ids=[...new Set([...favorites,...recents.filter(id=>!favorites.includes(id))])].slice(0,limit);return ids.map(id=>tools.find(t=>t.id===id)).filter(Boolean);}

// Uso: cuántas veces abriste cada herramienta, para subir las que más usás.
export function validUsage(value){const out={};if(value&&typeof value==='object')for(const tool of tools){const n=value[tool.id];if(Number.isInteger(n)&&n>0)out[tool.id]=Math.min(n,9999);}return out;}
export function bumpUsage(usage,id){return tools.some(t=>t.id===id)?validUsage({...usage,[id]:(usage[id]||0)+1}):validUsage(usage);}
export function topUsed(usage,exclude=[],limit=4,min=2){return tools.filter(t=>!exclude.includes(t.id)&&(usage[t.id]||0)>=min).sort((a,b)=>usage[b.id]-usage[a.id]||tools.indexOf(a)-tools.indexOf(b)).slice(0,limit);}
