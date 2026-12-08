"use client";

import { ChangeEvent, FormEvent, useMemo, useState, useSyncExternalStore } from "react";
import NextImage from "next/image";
import { Activity, Building2, Camera, ClipboardCheck, FileText, HardHat, Home, Plus, Printer, Search, ShieldAlert, Users } from "lucide-react";

type Tab = "dashboard" | "clients" | "facilities" | "inspections" | "technical" | "reports";
type Mode = "remote" | "assisted" | "onsite";
type Status = "draft" | "capture" | "information_required" | "ready" | "review" | "onsite_required" | "reporting" | "issued" | "closed";
type Severity = "unclassified" | "green" | "amber" | "red";
type CheckState = "pending" | "observed" | "not_applicable";
type Client = { id:string; name:string; taxId:string; contact:string; email:string; phone:string; createdAt:string };
type Facility = { id:string; clientId:string; name:string; address:string; rackType:string; manufacturer:string; moduleCount:number; levels:number; height:string; createdAt:string };
type Evidence = { id:string; name:string; dataUrl:string; category:string; module:number|null; capturedAt:string; note:string };
type Observation = { id:string; module:number; component:string; description:string; severity:Severity; action:string; createdAt:string };
type Measurement = { id:string; module:number|null; label:string; value:string; unit:string; method:string; measuredAt:string };
type ChecklistItem = { id:string; label:string; state:CheckState; note:string };
type Inspection = { id:string; facilityId:string; mode:Mode; status:Status; scope:string; inspector:string; createdAt:string; updatedAt:string; notes:string; evidence:Evidence[]; observations:Observation[]; measurements:Measurement[]; checklist:ChecklistItem[] };
type Store = { clients:Client[]; facilities:Facility[]; inspections:Inspection[] };
const KEY = "rri-workspace-v2";
const uid = () => "RRI-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2,6).toUpperCase();
const iso = () => new Date().toISOString();
const date = (v:string) => new Date(v).toLocaleDateString("es-ES");
const modeNames:Record<Mode,string> = {remote:"Remota",assisted:"Asistida",onsite:"Presencial"};
const statusNames:Record<Status,string> = {draft:"Borrador",capture:"Captura",information_required:"Información pendiente",ready:"Lista para revisión",review:"En revisión",onsite_required:"Visita requerida",reporting:"Informe en preparación",issued:"Emitido",closed:"Cerrado"};
const severityNames:Record<Severity,string> = {unclassified:"Sin clasificar",green:"Verde",amber:"Ámbar",red:"Rojo"};
const checklistSeed = ():ChecklistItem[] => [
  {id:"documents",label:"Documentación técnica disponible",state:"pending",note:""},
  {id:"layout",label:"Planos, distribución y configuración real",state:"pending",note:""},
  {id:"load-plate",label:"Placas de características y carga legibles",state:"pending",note:""},
  {id:"frames",label:"Bastidores, puntales y diagonales",state:"pending",note:""},
  {id:"beams",label:"Largueros, conectores y seguros",state:"pending",note:""},
  {id:"bases",label:"Placas base, calzos y anclajes",state:"pending",note:""},
  {id:"loads",label:"Unidades de carga, palets y estabilidad",state:"pending",note:""},
  {id:"floor",label:"Solera, juntas, fisuras y asentamiento",state:"pending",note:""},
  {id:"environment",label:"Pasillos, iluminación y orden",state:"pending",note:""},
  {id:"operation",label:"Operativa, impactos y protecciones",state:"pending",note:""}
];
const emptyStore:Store = {clients:[],facilities:[],inspections:[]};
const EMPTY_SNAPSHOT = JSON.stringify(emptyStore);
function subscribeStore(callback:()=>void) {
  window.addEventListener("storage",callback);
  window.addEventListener("rri-store-change",callback);
  return () => { window.removeEventListener("storage",callback); window.removeEventListener("rri-store-change",callback); };
}
function getStoreSnapshot() {
  const raw=window.localStorage.getItem(KEY);
  if(!raw)return EMPTY_SNAPSHOT;
  try {
    const value=JSON.parse(raw) as Store;
    if(Array.isArray(value.clients)&&Array.isArray(value.facilities)&&Array.isArray(value.inspections))return raw;
  } catch { /* Corrupt local cache falls back to an empty workspace. */ }
  return EMPTY_SNAPSHOT;
}
function getServerStoreSnapshot() { return EMPTY_SNAPSHOT; }
function writeStore(next:Store) {
  window.localStorage.setItem(KEY,JSON.stringify(next));
  window.dispatchEvent(new Event("rri-store-change"));
}

function readStore():Store {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return emptyStore;
    const value = JSON.parse(raw) as Store;
    if (!Array.isArray(value.clients)||!Array.isArray(value.facilities)||!Array.isArray(value.inspections)) return emptyStore;
    return value;
  } catch { return emptyStore; }
}
function compressImage(file:File):Promise<string> {
  return new Promise((resolve,reject)=>{
    const source = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const ratio = Math.min(1,1440/Math.max(img.width,img.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1,Math.round(img.width*ratio));
      canvas.height = Math.max(1,Math.round(img.height*ratio));
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(source); reject(new Error("No se pudo procesar la imagen")); return; }
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      const data = canvas.toDataURL("image/jpeg",0.68);
      URL.revokeObjectURL(source);
      resolve(data);
    };
    img.onerror = () => { URL.revokeObjectURL(source); reject(new Error("No se pudo leer el archivo")); };
    img.src = source;
  });
}
function newInspection(facilityId:string,mode:Mode,scope:string,inspector:string):Inspection {
  const stamp=iso();
  return {id:uid(),facilityId,mode,status:"capture",scope,inspector:inspector||"Pendiente de asignación",createdAt:stamp,updatedAt:stamp,notes:"",evidence:[],observations:[],measurements:[],checklist:checklistSeed()};
}
function Badge({children,tone="gray"}:{children:React.ReactNode;tone?:string}) { return <span className={"badge badge-"+tone}>{children}</span>; }

export default function HomePage() {
  const snapshot=useSyncExternalStore(subscribeStore,getStoreSnapshot,getServerStoreSnapshot);
  const store=useMemo(()=>JSON.parse(snapshot) as Store,[snapshot]);
  const [tab,setTab]=useState<Tab>("dashboard");
  const [selectedId,setSelectedId]=useState("");
  const [query,setQuery]=useState("");
  const [message,setMessage]=useState("");
  const [clientForm,setClientForm]=useState({name:"",taxId:"",contact:"",email:"",phone:""});
  const [facilityForm,setFacilityForm]=useState({clientId:"",name:"",address:"",rackType:"Convencional de paletización",manufacturer:"Por identificar",moduleCount:"1",levels:"1",height:""});
  const [inspectionForm,setInspectionForm]=useState({facilityId:"",mode:"remote" as Mode,scope:"Recopilación y evaluación preliminar de evidencias del sistema de almacenaje.",inspector:""});
  const [photo,setPhoto]=useState<File|null>(null);
  const [photoMeta,setPhotoMeta]=useState({category:"Vista general",module:"1",note:""});
  const [observationForm,setObservationForm]=useState({module:"1",component:"Puntal",description:"",severity:"unclassified" as Severity,action:""});
  const [measurementForm,setMeasurementForm]=useState({module:"1",label:"Desviación medida",value:"",unit:"mm",method:""});
  const [showClient,setShowClient]=useState(false);
  const [showFacility,setShowFacility]=useState(false);
  const [showInspection,setShowInspection]=useState(false);

  const setStore=(update:Store|((current:Store)=>Store))=>{
    const current=readStore();
    const next=typeof update==="function"?update(current):update;
    try { writeStore(next); }
    catch { setMessage("Almacenamiento local lleno. Exporta los datos y reduce el tamaño de las imágenes."); }
  };


  const selected = store.inspections.find(i=>i.id===selectedId) ?? null;
  const facility = selected ? store.facilities.find(f=>f.id===selected.facilityId) ?? null : null;
  const client = facility ? store.clients.find(c=>c.id===facility.clientId) ?? null : null;
  const pending = store.inspections.filter(i=>!["issued","closed"].includes(i.status));
  const evidenceCount = store.inspections.reduce((n,i)=>n+i.evidence.length,0);
  const filteredInspections = useMemo(()=>store.inspections.filter(i=>{
    const f=store.facilities.find(x=>x.id===i.facilityId);
    const c=f?store.clients.find(x=>x.id===f.clientId):null;
    const s=(i.id+" "+(f?.name??"")+" "+(c?.name??"")+" "+statusNames[i.status]).toLowerCase();
    return s.includes(query.toLowerCase());
  }),[store,query]);

  function updateInspection(id:string,fn:(i:Inspection)=>Inspection) {
    setStore(s=>({...s,inspections:s.inspections.map(i=>i.id===id?fn({...i,updatedAt:iso()}):i)}));
  }
  function addClient(e:FormEvent) {
    e.preventDefault();
    if(!clientForm.name.trim()) return;
    const item:Client={...clientForm,id:uid(),createdAt:iso()};
    setStore(s=>({...s,clients:[item,...s.clients]}));
    setClientForm({name:"",taxId:"",contact:"",email:"",phone:""});setShowClient(false);setMessage("Cliente registrado.");
  }
  function addFacility(e:FormEvent) {
    e.preventDefault();
    if(!facilityForm.clientId||!facilityForm.name.trim()) return;
    const item:Facility={id:uid(),clientId:facilityForm.clientId,name:facilityForm.name,address:facilityForm.address,rackType:facilityForm.rackType,manufacturer:facilityForm.manufacturer,moduleCount:Number(facilityForm.moduleCount),levels:Number(facilityForm.levels),height:facilityForm.height,createdAt:iso()};
    setStore(s=>({...s,facilities:[item,...s.facilities]}));
    setFacilityForm(v=>({...v,name:"",address:""}));setShowFacility(false);setMessage("Instalación registrada.");
  }
  function addInspection(e:FormEvent) {
    e.preventDefault();
    if(!inspectionForm.facilityId) return;
    const item=newInspection(inspectionForm.facilityId,inspectionForm.mode,inspectionForm.scope,inspectionForm.inspector);
    setStore(s=>({...s,inspections:[item,...s.inspections]}));setSelectedId(item.id);setTab("inspections");setShowInspection(false);setMessage("Expediente creado.");
  }
  async function addPhoto(e:FormEvent) {
    e.preventDefault();
    if(!selected||!photo) return;
    if(!photo.type.startsWith("image/")) {setMessage("Selecciona una imagen.");return;}
    if(photo.size>15*1024*1024) {setMessage("El archivo supera 15 MB.");return;}
    try {
      const dataUrl=await compressImage(photo);
      if(dataUrl.length>1_800_000){setMessage("La imagen comprimida sigue siendo demasiado grande para el modo local. Reduce la resolución o elige otra imagen.");return;}
      const item:Evidence={id:uid(),name:photo.name,dataUrl,category:photoMeta.category,module:photoMeta.module?Number(photoMeta.module):null,capturedAt:iso(),note:photoMeta.note};
      updateInspection(selected.id,i=>({...i,evidence:[item,...i.evidence]}));
      setPhoto(null);setPhotoMeta(v=>({...v,note:""}));setMessage("Evidencia incorporada al expediente.");
      const input=document.getElementById("photo-input") as HTMLInputElement|null;if(input)input.value="";
    } catch {setMessage("No se pudo procesar la imagen.");}
  }
  function addObservation(e:FormEvent) {
    e.preventDefault();if(!selected||!observationForm.description.trim())return;
    const item:Observation={id:uid(),module:Number(observationForm.module)||1,component:observationForm.component,description:observationForm.description,severity:observationForm.severity,action:observationForm.action,createdAt:iso()};
    updateInspection(selected.id,i=>({...i,observations:[item,...i.observations]}));
    setObservationForm(v=>({...v,description:"",action:"",severity:"unclassified"}));setMessage("Observación registrada.");
  }
  function addMeasurement(e:FormEvent) {
    e.preventDefault();if(!selected||!measurementForm.label.trim()||measurementForm.value==="")return;
    const item:Measurement={id:uid(),module:measurementForm.module?Number(measurementForm.module):null,label:measurementForm.label,value:measurementForm.value,unit:measurementForm.unit,method:measurementForm.method,measuredAt:iso()};
    updateInspection(selected.id,i=>({...i,measurements:[item,...i.measurements]}));
    setMeasurementForm(v=>({...v,value:"",method:""}));setMessage("Medición registrada.");
  }
  function updateChecklist(id:string,state:CheckState,note:string) {
    if(!selected)return;
    updateInspection(selected.id,i=>({...i,checklist:i.checklist.map(x=>x.id===id?{...x,state,note}:x)}));
  }
  function updateStatus(status:Status) { if(selected) updateInspection(selected.id,i=>({...i,status})); }
  function exportData() {
    const blob=new Blob([JSON.stringify(store,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download="rri-export-"+new Date().toISOString().slice(0,10)+".json";a.click();URL.revokeObjectURL(url);
  }
  function importData(e:ChangeEvent<HTMLInputElement>) {
    const file=e.target.files?.[0];if(!file)return;
    const reader=new FileReader();
    reader.onload=()=>{try{const v=JSON.parse(String(reader.result)) as Store;if(!Array.isArray(v.clients)||!Array.isArray(v.facilities)||!Array.isArray(v.inspections))throw new Error();setStore(v);setMessage("Copia de datos importada.");}catch{setMessage("El archivo no contiene una exportación RRI válida.");}};
    reader.readAsText(file);e.target.value="";
  }
  function openInspection(id:string){setSelectedId(id);setTab("inspections");}

  const nav: {id:Tab;label:string;icon:typeof Home}[]=[
    {id:"dashboard",label:"Resumen",icon:Home},{id:"clients",label:"Clientes",icon:Users},{id:"facilities",label:"Instalaciones",icon:Building2},{id:"inspections",label:"Expedientes",icon:ClipboardCheck},{id:"technical",label:"Panel técnico",icon:HardHat},{id:"reports",label:"Informes",icon:FileText}
  ];
  const title:Record<Tab,string>={dashboard:"Resumen operativo",clients:"Clientes",facilities:"Instalaciones",inspections:"Expedientes de inspección",technical:"Panel técnico",reports:"Informes y documentación"};

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">R</div><div><b>REMOTE RACK<br/>INSPECTION</b><small>TECHNICAL PLATFORM</small></div></div>
      <div className="nav-caption">Espacio de trabajo</div>
      <nav>{nav.map(n=>{const Icon=n.icon;return <button key={n.id} className={"nav-item "+(tab===n.id?"active":"")} onClick={()=>setTab(n.id)}><Icon size={17}/>{n.label}</button>;})}</nav>
      <div className="sidebar-bottom"><Activity size={15}/><b>RRI · MVP 0.2</b><p>Modo local de desarrollo. Los datos no se sincronizan con un servidor.</p></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="muted">REMOTE RACK INSPECTION / </span><b>{title[tab]}</b></div><div className="user-chip"><span className="avatar">RRI</span><span>Entorno local</span></div></header>
      <div className="mobile-nav">{nav.map(n=><button key={n.id} className={tab===n.id?"active":""} onClick={()=>setTab(n.id)}>{n.label}</button>)}</div>
      <section className="content">
        <div className="environment"><span/> MODO LOCAL · No introducir datos personales o información confidencial de clientes. Configura autenticación y almacenamiento remoto antes de uso real.</div>
        {message&&<div className="toast" role="status">{message}<button onClick={()=>setMessage("")}>×</button></div>}
        <div className="page-heading"><div><div className="eyebrow">Gestión técnica</div><h1>{title[tab]}</h1><p>Registro trazable de clientes, instalaciones, evidencias y revisiones.</p></div>
          <div className="heading-actions"><button className="btn secondary" onClick={exportData}>Exportar datos</button><button className="btn primary" onClick={()=>{if(tab==="clients")setShowClient(true);else if(tab==="facilities")setShowFacility(true);else{setTab("inspections");setShowInspection(true);}}}><Plus size={15}/> Nuevo {tab==="clients"?"cliente":tab==="facilities"?"instalación":"expediente"}</button></div>
        </div>

        {tab==="dashboard"&&<><div className="stats">
          <div className="stat"><span>Clientes</span><b>{store.clients.length}</b><Users/></div><div className="stat"><span>Instalaciones</span><b>{store.facilities.length}</b><Building2/></div><div className="stat"><span>Expedientes abiertos</span><b>{pending.length}</b><ClipboardCheck/></div><div className="stat"><span>Evidencias</span><b>{evidenceCount}</b><Camera/></div>
        </div><div className="columns"><section className="panel"><div className="panel-head"><div><h2>Actividad reciente</h2><p>Últimos expedientes creados o actualizados</p></div><button className="text-button" onClick={()=>setTab("inspections")}>Ver expedientes →</button></div>
          {store.inspections.length===0?<Empty text="Todavía no hay expedientes. Registra un cliente, una instalación y crea la primera inspección."/>:<div className="table-scroll"><table><thead><tr><th>Expediente</th><th>Cliente / instalación</th><th>Modalidad</th><th>Estado</th><th>Fecha</th></tr></thead><tbody>{store.inspections.slice().sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,8).map(i=>{const f=store.facilities.find(x=>x.id===i.facilityId);const c=f?store.clients.find(x=>x.id===f.clientId):null;return <tr key={i.id}><td><button className="link-button" onClick={()=>openInspection(i.id)}>{i.id}</button></td><td>{c?.name??"—"}<small>{f?.name??"—"}</small></td><td>{modeNames[i.mode]}</td><td><Status status={i.status}/></td><td>{date(i.createdAt)}</td></tr>;})}</tbody></table></div>}
        </section><section className="panel"><div className="panel-head"><div><h2>Accesos rápidos</h2><p>Operaciones habituales</p></div></div><div className="quick-links"><button onClick={()=>{setTab("clients");setShowClient(true)}}><Users/>Registrar cliente</button><button onClick={()=>{setTab("facilities");setShowFacility(true)}}><Building2/>Registrar instalación</button><button onClick={()=>{setTab("inspections");setShowInspection(true);}}><ClipboardCheck/>Abrir expediente</button><button onClick={()=>setTab("technical")}><HardHat/>Panel técnico</button></div><div className="notice warning"><ShieldAlert size={16}/> La falta de fotografías o mediciones no equivale a ausencia de daños ni a conformidad de la instalación.</div></section></div></>}

        {tab==="clients"&&<section className="panel">{showClient&&<form className="form-card" onSubmit={addClient}><h2>Alta de cliente</h2><div className="form-grid"><Field label="Razón social *"><input required value={clientForm.name} onChange={e=>setClientForm({...clientForm,name:e.target.value})}/></Field><Field label="NIF/CIF"><input value={clientForm.taxId} onChange={e=>setClientForm({...clientForm,taxId:e.target.value})}/></Field><Field label="Persona de contacto"><input value={clientForm.contact} onChange={e=>setClientForm({...clientForm,contact:e.target.value})}/></Field><Field label="Correo electrónico"><input type="email" value={clientForm.email} onChange={e=>setClientForm({...clientForm,email:e.target.value})}/></Field><Field label="Teléfono"><input value={clientForm.phone} onChange={e=>setClientForm({...clientForm,phone:e.target.value})}/></Field></div><Actions cancel={()=>setShowClient(false)} submit="Guardar cliente"/></form>}
          <div className="panel-head"><div><h2>Clientes registrados</h2><p>{store.clients.length} clientes</p></div></div>{store.clients.length===0?<Empty text="No hay clientes registrados."/>:<div className="table-scroll"><table><thead><tr><th>Empresa</th><th>Contacto</th><th>Email</th><th>Instalaciones</th><th>Alta</th></tr></thead><tbody>{store.clients.map(c=><tr key={c.id}><td><b>{c.name}</b><small>{c.taxId||"NIF/CIF no indicado"}</small></td><td>{c.contact||"—"}<small>{c.phone}</small></td><td>{c.email||"—"}</td><td>{store.facilities.filter(f=>f.clientId===c.id).length}</td><td>{date(c.createdAt)}</td></tr>)}</tbody></table></div>}</section>}

        {tab==="facilities"&&<section className="panel">{showFacility&&<form className="form-card" onSubmit={addFacility}><h2>Alta de instalación</h2><div className="form-grid"><Field label="Cliente *"><select required value={facilityForm.clientId} onChange={e=>setFacilityForm({...facilityForm,clientId:e.target.value})}><option value="">Seleccionar</option>{store.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></Field><Field label="Nombre *"><input required value={facilityForm.name} onChange={e=>setFacilityForm({...facilityForm,name:e.target.value})}/></Field><Field label="Dirección"><input value={facilityForm.address} onChange={e=>setFacilityForm({...facilityForm,address:e.target.value})}/></Field><Field label="Tipo de sistema"><select value={facilityForm.rackType} onChange={e=>setFacilityForm({...facilityForm,rackType:e.target.value})}><option>Convencional de paletización</option><option>Picking</option><option>Cantilever</option><option>Compacta / drive-in</option><option>Otro / por identificar</option></select></Field><Field label="Fabricante"><input value={facilityForm.manufacturer} onChange={e=>setFacilityForm({...facilityForm,manufacturer:e.target.value})}/></Field><Field label="Módulos"><input type="number" min="1" max="10" required value={facilityForm.moduleCount} onChange={e=>setFacilityForm({...facilityForm,moduleCount:e.target.value})}/></Field><Field label="Niveles"><input type="number" min="1" max="30" required value={facilityForm.levels} onChange={e=>setFacilityForm({...facilityForm,levels:e.target.value})}/></Field><Field label="Altura aproximada"><input value={facilityForm.height} onChange={e=>setFacilityForm({...facilityForm,height:e.target.value})}/></Field></div><Actions cancel={()=>setShowFacility(false)} submit="Guardar instalación"/></form>}
          <div className="panel-head"><div><h2>Instalaciones registradas</h2><p>{store.facilities.length} instalaciones</p></div></div>{store.facilities.length===0?<Empty text="Registra un cliente antes de dar de alta una instalación."/>:<div className="table-scroll"><table><thead><tr><th>Instalación</th><th>Cliente</th><th>Sistema</th><th>Módulos</th><th>Niveles</th><th>Fabricante</th></tr></thead><tbody>{store.facilities.map(f=><tr key={f.id}><td><b>{f.name}</b><small>{f.address}</small></td><td>{store.clients.find(c=>c.id===f.clientId)?.name??"—"}</td><td>{f.rackType}</td><td>{f.moduleCount}</td><td>{f.levels}</td><td>{f.manufacturer}</td></tr>)}</tbody></table></div>}</section>}

        {tab==="inspections"&&<><section className="panel">{showInspection&&<form className="form-card" onSubmit={addInspection}><h2>Crear expediente</h2><div className="form-grid"><Field label="Instalación *"><select required value={inspectionForm.facilityId} onChange={e=>setInspectionForm({...inspectionForm,facilityId:e.target.value})}><option value="">Seleccionar instalación</option>{store.facilities.map(f=><option key={f.id} value={f.id}>{store.clients.find(c=>c.id===f.clientId)?.name} — {f.name}</option>)}</select></Field><Field label="Modalidad"><select value={inspectionForm.mode} onChange={e=>setInspectionForm({...inspectionForm,mode:e.target.value as Mode})}><option value="remote">Remota</option><option value="assisted">Asistida</option><option value="onsite">Presencial</option></select></Field><Field label="Técnico asignado"><input value={inspectionForm.inspector} onChange={e=>setInspectionForm({...inspectionForm,inspector:e.target.value})}/></Field><Field label="Alcance" wide><textarea value={inspectionForm.scope} onChange={e=>setInspectionForm({...inspectionForm,scope:e.target.value})}/></Field></div><Actions cancel={()=>setShowInspection(false)} submit="Crear expediente"/></form>}
          <div className="panel-head"><div><h2>Expedientes</h2><p>{filteredInspections.length} resultados</p></div><div className="search"><Search size={15}/><input placeholder="Buscar por cliente, instalación o ID" value={query} onChange={e=>setQuery(e.target.value)}/></div></div>{filteredInspections.length===0?<Empty text="No hay expedientes que coincidan con la búsqueda."/>:<div className="table-scroll"><table><thead><tr><th>Expediente</th><th>Cliente</th><th>Instalación</th><th>Modalidad</th><th>Estado</th><th>Actualizado</th><th/></tr></thead><tbody>{filteredInspections.map(i=>{const f=store.facilities.find(x=>x.id===i.facilityId);const c=f?store.clients.find(x=>x.id===f.clientId):null;return <tr key={i.id}><td><button className="link-button" onClick={()=>setSelectedId(i.id)}>{i.id}</button></td><td>{c?.name??"—"}</td><td>{f?.name??"—"}</td><td>{modeNames[i.mode]}</td><td><Status status={i.status}/></td><td>{date(i.updatedAt)}</td><td><button className="btn secondary small" onClick={()=>setSelectedId(i.id)}>Abrir</button></td></tr>;})}</tbody></table></div>}</section>
          {selected&&facility&&client&&<section className="panel detail-panel"><div className="panel-head"><div><div className="eyebrow">Expediente seleccionado</div><h2>{selected.id}</h2><p>{client.name} · {facility.name} · {modeNames[selected.mode]}</p></div><div className="heading-actions"><Status status={selected.status}/><button className="btn secondary" onClick={()=>window.print()}><Printer size={15}/> Informe</button></div></div>
            <div className="detail-stats"><div><span>Fecha de alta</span><b>{date(selected.createdAt)}</b></div><div><span>Módulos</span><b>{facility.moduleCount}</b></div><div><span>Evidencias</span><b>{selected.evidence.length}</b></div><div><span>Observaciones</span><b>{selected.observations.length}</b></div><div><span>Mediciones</span><b>{selected.measurements.length}</b></div></div>
            <div className="form-grid"><Field label="Estado del expediente"><select value={selected.status} onChange={e=>updateStatus(e.target.value as Status)}>{Object.entries(statusNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field><Field label="Técnico responsable"><input value={selected.inspector} onChange={e=>updateInspection(selected.id,i=>({...i,inspector:e.target.value}))}/></Field><Field label="Alcance" wide><textarea value={selected.scope} onChange={e=>updateInspection(selected.id,i=>({...i,scope:e.target.value}))}/></Field><Field label="Notas internas" wide><textarea value={selected.notes} onChange={e=>updateInspection(selected.id,i=>({...i,notes:e.target.value}))}/></Field></div>
            <div className="section-divider"><h3>Protocolo de revisión</h3><p>Lista de control para registrar el alcance documental y de campo. No calcula conformidad ni sustituye la evaluación del técnico.</p></div>
            <div className="checklist">{selected.checklist.map(item=><div className="check-row" key={item.id}><b>{item.label}</b><select value={item.state} onChange={e=>updateChecklist(item.id,e.target.value as CheckState,item.note)}><option value="pending">Pendiente</option><option value="observed">Revisado</option><option value="not_applicable">No aplica</option></select><input placeholder="Notas / referencia" value={item.note} onChange={e=>updateChecklist(item.id,item.state,e.target.value)}/></div>)}</div>
            <div className="section-divider"><h3>Evidencias fotográficas</h3><p>Fotografías asociadas a categoría y módulo. Se comprimen en el navegador para el modo local.</p></div>
            <form className="form-card" onSubmit={addPhoto}><div className="form-grid"><Field label="Archivo de imagen"><input id="photo-input" type="file" accept="image/*" capture="environment" required onChange={e=>setPhoto(e.target.files?.[0]??null)}/></Field><Field label="Categoría"><select value={photoMeta.category} onChange={e=>setPhotoMeta({...photoMeta,category:e.target.value})}>{["Vista general","Bastidor / puntal","Larguero / conector","Placa de carga","Base / anclaje","Daño observado","Unidad de carga","Entorno / solera","Otra"].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Módulo"><select value={photoMeta.module} onChange={e=>setPhotoMeta({...photoMeta,module:e.target.value})}>{Array.from({length:facility.moduleCount},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></Field><Field label="Descripción"><input value={photoMeta.note} onChange={e=>setPhotoMeta({...photoMeta,note:e.target.value})}/></Field></div><Actions cancel={()=>setPhoto(null)} submit="Añadir evidencia" disabled={!photo}/></form>
            {selected.evidence.length>0&&<div className="photo-grid">{selected.evidence.map(ev=><article className="photo-card" key={ev.id}><NextImage src={ev.dataUrl} alt={ev.category} width={600} height={400} unoptimized/><div><b>{ev.category} · Módulo {ev.module??"—"}</b><small>{ev.name}</small><small>{date(ev.capturedAt)} · {ev.note}</small></div></article>)}</div>}
            <div className="section-divider"><h3>Observaciones técnicas</h3><p>Registrar hechos, ubicación y propuesta de actuación. La clasificación debe ser confirmada por personal competente.</p></div>
            <form className="form-card" onSubmit={addObservation}><div className="form-grid"><Field label="Módulo"><select value={observationForm.module} onChange={e=>setObservationForm({...observationForm,module:e.target.value})}>{Array.from({length:facility.moduleCount},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></Field><Field label="Componente"><select value={observationForm.component} onChange={e=>setObservationForm({...observationForm,component:e.target.value})}>{["Puntal","Diagonal / celosía","Larguero","Conector","Placa base","Anclaje","Pasador de seguridad","Protección","Placa de características","Unidad de carga","Solera","Otro"].map(x=><option key={x}>{x}</option>)}</select></Field><Field label="Descripción observada *" wide><textarea required value={observationForm.description} onChange={e=>setObservationForm({...observationForm,description:e.target.value})} placeholder="Hechos observables, ubicación y contexto. No introducir conclusiones sin soporte."/></Field><Field label="Clasificación"><select value={observationForm.severity} onChange={e=>setObservationForm({...observationForm,severity:e.target.value as Severity})}>{Object.entries(severityNames).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></Field><Field label="Acción / seguimiento"><input value={observationForm.action} onChange={e=>setObservationForm({...observationForm,action:e.target.value})}/></Field></div><Actions cancel={()=>setObservationForm(v=>({...v,description:"",action:""}))} submit="Registrar observación"/></form>
            {selected.observations.length>0&&<div className="table-scroll"><table><thead><tr><th>Módulo</th><th>Componente</th><th>Descripción</th><th>Clasificación</th><th>Actuación</th></tr></thead><tbody>{selected.observations.map(o=><tr key={o.id}><td>{o.module}</td><td>{o.component}</td><td>{o.description}</td><td><Badge tone={o.severity==="red"?"red":o.severity==="amber"?"amber":o.severity==="green"?"green":"gray"}>{severityNames[o.severity]}</Badge></td><td>{o.action||"Pendiente"}</td></tr>)}</tbody></table></div>}
            <div className="section-divider"><h3>Mediciones</h3><p>Registra valor, unidad, método y módulo. La app no aplica umbrales automáticos.</p></div>
            <form className="form-card" onSubmit={addMeasurement}><div className="form-grid"><Field label="Parámetro"><input required value={measurementForm.label} onChange={e=>setMeasurementForm({...measurementForm,label:e.target.value})}/></Field><Field label="Valor"><input required type="number" step="any" value={measurementForm.value} onChange={e=>setMeasurementForm({...measurementForm,value:e.target.value})}/></Field><Field label="Unidad"><input required value={measurementForm.unit} onChange={e=>setMeasurementForm({...measurementForm,unit:e.target.value})}/></Field><Field label="Módulo"><select value={measurementForm.module} onChange={e=>setMeasurementForm({...measurementForm,module:e.target.value})}>{Array.from({length:facility.moduleCount},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></Field><Field label="Método / instrumento" wide><input value={measurementForm.method} onChange={e=>setMeasurementForm({...measurementForm,method:e.target.value})}/></Field></div><Actions cancel={()=>setMeasurementForm(v=>({...v,value:"",method:""}))} submit="Guardar medición"/></form>
            {selected.measurements.length>0&&<div className="table-scroll"><table><thead><tr><th>Módulo</th><th>Parámetro</th><th>Valor</th><th>Método / instrumento</th><th>Fecha</th></tr></thead><tbody>{selected.measurements.map(m=><tr key={m.id}><td>{m.module??"—"}</td><td>{m.label}</td><td>{m.value} {m.unit}</td><td>{m.method||"—"}</td><td>{date(m.measuredAt)}</td></tr>)}</tbody></table></div>}
            <div className="notice warning"><ShieldAlert size={16}/> El registro digital no acredita por sí mismo la seguridad estructural. Las comprobaciones de geometría, anclajes, capacidad resistente y elementos ocultos pueden exigir inspección presencial, documentación del fabricante o cálculo estructural.</div>
          </section>}
        </>}

        {tab==="technical"&&<section className="panel"><div className="panel-head"><div><h2>Cola de revisión</h2><p>Expedientes abiertos y evidencias pendientes de evaluación.</p></div></div>{pending.length===0?<Empty text="No hay expedientes pendientes."/>:<div className="table-scroll"><table><thead><tr><th>Expediente</th><th>Cliente</th><th>Instalación</th><th>Evidencias</th><th>Observaciones</th><th>Estado</th><th/></tr></thead><tbody>{pending.map(i=>{const f=store.facilities.find(x=>x.id===i.facilityId);const c=f?store.clients.find(x=>x.id===f.clientId):null;return <tr key={i.id}><td>{i.id}</td><td>{c?.name}</td><td>{f?.name}</td><td>{i.evidence.length}</td><td>{i.observations.length}</td><td><Status status={i.status}/></td><td><button className="btn secondary small" onClick={()=>openInspection(i.id)}>Revisar</button></td></tr>;})}</tbody></table></div>}</section>}

        {tab==="reports"&&<section className="panel"><div className="panel-head"><div><h2>Documentación de expedientes</h2><p>Generación de informe imprimible por expediente.</p></div><FileText/></div>{store.inspections.length===0?<Empty text="No hay expedientes para documentar."/>:<div className="table-scroll"><table><thead><tr><th>Expediente</th><th>Cliente</th><th>Instalación</th><th>Estado</th><th>Documento</th></tr></thead><tbody>{store.inspections.map(i=>{const f=store.facilities.find(x=>x.id===i.facilityId);const c=f?store.clients.find(x=>x.id===f.clientId):null;return <tr key={i.id}><td>{i.id}</td><td>{c?.name}</td><td>{f?.name}</td><td><Status status={i.status}/></td><td><button className="btn secondary small" onClick={()=>openInspection(i.id)}>Abrir informe</button></td></tr>;})}</tbody></table></div>}<div className="notice warning">Los informes generados en esta versión son borradores de trabajo. No son certificados, dictámenes de conformidad ni documentos firmados.</div></section>}

        <div className="footer-tools"><label className="btn secondary file-label">Importar copia JSON<input type="file" accept="application/json" onChange={importData}/></label><span>Los datos se guardan en este navegador. Exporta copias periódicas.</span></div>
        <div className="print-only">{selected&&facility&&client?<Report inspection={selected} facility={facility} client={client}/>:<p>Selecciona un expediente para imprimir su informe.</p>}</div>
      </section>
    </main>
  </div>;
}

function Status({status}:{status:Status}){const tone=status==="issued"||status==="closed"?"green":status==="onsite_required"||status==="information_required"?"amber":status==="review"?"blue":"gray";return <Badge tone={tone}>{statusNames[status]}</Badge>;}
function Empty({text}:{text:string}){return <div className="empty"><b>{text}</b></div>;}
function Field({label,children,wide=false}:{label:string;children:React.ReactNode;wide?:boolean}){return <label className={"field "+(wide?"wide":"")}><span>{label}</span>{children}</label>;}
function Actions({cancel,submit,disabled=false}:{cancel:()=>void;submit:string;disabled?:boolean}){return <div className="form-actions"><button type="button" className="btn secondary" onClick={cancel}>Cancelar / limpiar</button><button className="btn primary" disabled={disabled}>{submit}</button></div>;}
function Report({inspection,facility,client}:{inspection:Inspection;facility:Facility;client:Client}) {
  return <article className="report"><header><b>REMOTE RACK INSPECTION</b><span>BORRADOR DE TRABAJO · NO CERTIFICADO</span></header><h1>Informe de inspección / evaluación</h1><p>Expediente: {inspection.id} · Fecha de alta: {date(inspection.createdAt)}</p><h2>1. Identificación</h2><p>Cliente: {client.name}<br/>Instalación: {facility.name}<br/>Dirección: {facility.address}<br/>Sistema: {facility.rackType} · Fabricante: {facility.manufacturer}<br/>Módulos: {facility.moduleCount} · Niveles: {facility.levels}<br/>Modalidad: {modeNames[inspection.mode]} · Técnico: {inspection.inspector}</p><h2>2. Alcance</h2><p>{inspection.scope}</p><h2>3. Lista de comprobación</h2><ul>{inspection.checklist.map(c=><li key={c.id}>{c.label}: {c.state==="observed"?"Revisado":c.state==="not_applicable"?"No aplica":"Pendiente"} {c.note&&"— "+c.note}</li>)}</ul><h2>4. Evidencias ({inspection.evidence.length})</h2><ul>{inspection.evidence.map(e=><li key={e.id}>{e.category} · Módulo {e.module??"—"} · {e.name} · {date(e.capturedAt)} {e.note}</li>)}</ul><h2>5. Observaciones ({inspection.observations.length})</h2>{inspection.observations.length?<ul>{inspection.observations.map(o=><li key={o.id}>Módulo {o.module} · {o.component}: {o.description}. Clasificación registrada: {severityNames[o.severity]}. Actuación: {o.action||"Pendiente de definir"}.</li>)}</ul>:<p>No hay observaciones registradas. Esto no equivale a ausencia de daños ni a resultado favorable.</p>}<h2>6. Mediciones ({inspection.measurements.length})</h2><ul>{inspection.measurements.map(m=><li key={m.id}>Módulo {m.module??"—"} · {m.label}: {m.value} {m.unit}. Método: {m.method||"No indicado"}.</li>)}</ul><h2>7. Limitaciones</h2><p>La evaluación remota depende de la calidad, alcance y trazabilidad de la información aportada. Las fotografías no verifican por sí solas verticalidad, deformaciones dimensionales, anclajes, solera, capacidad de carga ni elementos ocultos. Cuando proceda, se requerirá inspección presencial, documentación técnica del fabricante y/o comprobación de cálculo por personal competente.</p><div className="report-warning">BORRADOR DE TRABAJO. Este documento no es una certificación, validación de uso, declaración de conformidad ni autorización de carga. Requiere revisión y aprobación técnica expresa antes de su emisión profesional.</div></article>;
}