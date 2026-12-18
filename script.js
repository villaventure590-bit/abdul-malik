/* ABDUL MALIK APARTMENTS - Supabase owner dashboard */
const SUPABASE_URL = "https://qtxfkgbmsrmgmxacwbwd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_LDZgzxKtQNVPldVuu4QeqQ_MNIeHUzx";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

let currentUser = null, flats = [], tenants = [], agreements = [], invoices = [], payments = [];
const $ = id => document.getElementById(id);
const money = n => "Rs. " + Number(n || 0).toLocaleString("en-PK");
const safe = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const dateText = v => v ? new Date(v + "T00:00:00").toLocaleDateString("en-PK") : "—";
const methodText = v => ({cash:"Cash",bank_transfer:"Bank transfer",jazzcash:"JazzCash",easypaisa:"Easypaisa"}[v] || v);

function message(text, type="success") {
  const el = $("appMessage"); el.textContent = text; el.className = "app-message show " + type;
  window.scrollTo({top:0,behavior:"smooth"}); setTimeout(()=>el.classList.remove("show"),6000);
}
function loginMessage(text) { $("loginMessage").textContent = text; }

async function isAuthorized(user) {
  const {data,error} = await db.from("admin_users").select("user_id").eq("user_id",user.id).maybeSingle();
  return !error && !!data;
}
async function enterDashboard(user) {
  if (!await isAuthorized(user)) {
    await db.auth.signOut(); currentUser=null;
    $("app").classList.add("hidden"); $("loginScreen").classList.remove("hidden");
    loginMessage("This account is not authorized as the property owner. Complete the owner setup SQL first.");
    return;
  }
  currentUser=user; $("loginScreen").classList.add("hidden"); $("app").classList.remove("hidden");
  loginMessage(""); await loadAllData();
}
$("loginForm").addEventListener("submit", async e=>{
  e.preventDefault(); loginMessage("Signing in...");
  const {data,error}=await db.auth.signInWithPassword({email:$("email").value.trim(),password:$("password").value});
  if(error){loginMessage(error.message);return;}
  await enterDashboard(data.user);
});
$("logoutButton").addEventListener("click",async()=>{
  await db.auth.signOut(); currentUser=null; $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden"); $("loginForm").reset();
});
db.auth.getSession().then(async ({data,error})=>{
  if(error){loginMessage(error.message);return;}
  if(data.session) await enterDashboard(data.session.user);
});

function openPage(name){
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  document.querySelectorAll(".nav-link").forEach(b=>b.classList.toggle("active",b.dataset.page===name));
  $(name+"Page")?.classList.add("active");
  $("pageTitle").textContent=({dashboard:"Dashboard",tenants:"Tenants",flats:"Apartments",agreements:"Agreements",payments:"Payments"})[name]||"Dashboard";
  $("sidebar").classList.remove("open");
}
document.querySelectorAll(".nav-link").forEach(b=>b.addEventListener("click",()=>openPage(b.dataset.page)));
document.querySelectorAll("[data-go]").forEach(b=>b.addEventListener("click",()=>openPage(b.dataset.go)));
$("menuButton").addEventListener("click",()=>$("sidebar").classList.toggle("open"));

async function loadAllData(){
  try{
    const q=await Promise.all([
      db.from("flats").select("*").order("flat_number"),
      db.from("tenants").select("*").order("created_at",{ascending:false}),
      db.from("rental_agreements").select("*").order("created_at",{ascending:false}),
      db.from("rent_invoices").select("*").order("due_date",{ascending:false}),
      db.from("payments").select("*").order("payment_date",{ascending:false})
    ]);
    const failed=q.find(x=>x.error); if(failed) throw failed.error;
    [flats,tenants,agreements,invoices,payments]=q.map(x=>x.data||[]);
    renderAll();
  }catch(e){message("Database loading error: "+e.message,"error");}
}
function renderAll(){renderDashboard();renderFlats();renderTenants();renderAgreements();renderPayments();populateFlatSelect();populateInvoiceSelect();}
function flatForAgreement(a){return flats.find(f=>f.id===a?.flat_id);}
function tenantForAgreement(a){return tenants.find(t=>t.id===a?.tenant_id);}
function renderDashboard(){
  $("totalFlats").textContent=flats.length;
  $("occupiedFlats").textContent=flats.filter(f=>f.status==="occupied").length;
  $("totalTenants").textContent=tenants.length;
  $("totalReceived").textContent=money(payments.reduce((s,p)=>s+Number(p.amount),0));
  $("todayDate").textContent=new Date().toLocaleDateString("en-PK",{day:"numeric",month:"long",year:"numeric"});
  $("year").textContent=new Date().getFullYear();
  $("dashboardFlats").innerHTML=flats.map(f=>`<article class="flat-card"><h3>Apartment ${safe(f.flat_number)}</h3><p>Status: <span class="status ${safe(f.status)}">${safe(f.status)}</span></p><p>Monthly rent: ${money(f.monthly_rent)}</p></article>`).join("")||"No apartments configured.";
  $("recentPayments").innerHTML=payments.slice(0,5).map(p=>{
    const inv=invoices.find(i=>i.id===p.invoice_id), a=agreements.find(x=>x.id===inv?.agreement_id), t=tenantForAgreement(a);
    return `<tr><td>${safe(t?.full_name||"Tenant")}</td><td>${money(p.amount)}</td><td>${dateText(p.payment_date)}</td><td>${safe(methodText(p.payment_method))}</td></tr>`;
  }).join("")||'<tr><td colspan="4">No payments recorded.</td></tr>';
}
function renderFlats(){
  $("allFlats").innerHTML=flats.map(f=>{
    const a=agreements.find(x=>x.flat_id===f.id&&x.status==="active"),t=tenantForAgreement(a);
    return `<article class="flat-card"><h3>Apartment ${safe(f.flat_number)}</h3><p>Status: <span class="status ${safe(f.status)}">${safe(f.status)}</span></p><p>Monthly rent: ${money(f.monthly_rent)}</p><p>Tenant: ${safe(t?.full_name||"No tenant assigned")}</p></article>`;
  }).join("")||"No apartments found.";
}
function populateFlatSelect(){
  $("flatSelect").innerHTML='<option value="">Select vacant apartment</option>'+flats.filter(f=>f.status==="vacant").map(f=>`<option value="${f.id}">Apartment ${safe(f.flat_number)}</option>`).join("");
}
function renderTenants(){
  $("tenantsTable").innerHTML=tenants.map(t=>{
    const a=agreements.find(x=>x.tenant_id===t.id&&x.status==="active"),f=flatForAgreement(a);
    return `<tr><td>${safe(t.full_name)}</td><td>${safe(t.cnic)}</td><td>${safe(t.phone)}</td><td>${f?"Apartment "+safe(f.flat_number):"—"}</td><td>${money(a?.monthly_rent)}</td><td>${a?"Active":"No active agreement"}</td></tr>`;
  }).join("")||'<tr><td colspan="6">No tenants registered.</td></tr>';
}
function renderAgreements(){
  $("agreementsTable").innerHTML=agreements.map(a=>{
    const t=tenantForAgreement(a),f=flatForAgreement(a);
    return `<tr><td>${safe(t?.full_name||"Tenant")}</td><td>${f?"Apartment "+safe(f.flat_number):"—"}</td><td>${money(a.monthly_rent)}</td><td>${dateText(a.start_date)}</td><td>${dateText(a.end_date)}</td><td>${safe(a.status)}</td></tr>`;
  }).join("")||'<tr><td colspan="6">No agreements registered.</td></tr>';
}

$("tenantForm").addEventListener("submit",async e=>{
  e.preventDefault(); if(!currentUser){message("Please sign in first.","error");return;}
  const flatId=$("flatSelect").value,rent=Number($("monthlyRent").value),start=$("startDate").value,end=$("endDate").value||null;
  if(!flatId||rent<=0||!start||(end&&end<start)){message("Check apartment, rent and agreement dates.","error");return;}
  const selected=flats.find(f=>f.id===flatId); if(!selected||selected.status!=="vacant"){message("That apartment is not vacant.","error");return;}
  try{
    const {data:t,error:te}=await db.from("tenants").insert({
      full_name:$("tenantName").value.trim(),father_name:$("fatherName").value.trim()||null,
      cnic:$("cnic").value.trim(),phone:$("phone").value.trim(),address:$("tenantAddress").value.trim()||null
    }).select().single(); if(te)throw te;
    const {data:a,error:ae}=await db.from("rental_agreements").insert({
      tenant_id:t.id,flat_id:flatId,monthly_rent:rent,security_deposit:Number($("securityDeposit").value||0),
      start_date:start,end_date:end,due_day:10,status:"active"
    }).select().single();
    if(ae){await db.from("tenants").delete().eq("id",t.id);throw ae;}
    const month=start.slice(0,7)+"-01", due=start.slice(0,7)+"-10";
    const {error:ie}=await db.from("rent_invoices").insert({agreement_id:a.id,billing_month:month,due_date:due,amount_due:rent,status:"unpaid"});
    if(ie)throw ie;
    const {error:fe}=await db.from("flats").update({status:"occupied",monthly_rent:rent}).eq("id",flatId);
    if(fe)throw fe;
    $("tenantForm").reset();$("securityDeposit").value="0";await loadAllData();message("Tenant and agreement saved.");
  }catch(err){message("Could not save tenant: "+err.message,"error");}
});

function populateInvoiceSelect(){
  const open=invoices.filter(i=>i.status!=="paid");
  $("invoiceSelect").innerHTML='<option value="">Select tenant invoice</option>'+open.map(i=>{
    const a=agreements.find(x=>x.id===i.agreement_id),t=tenantForAgreement(a);
    const paid=payments.filter(p=>p.invoice_id===i.id).reduce((s,p)=>s+Number(p.amount),0);
    const balance=Number(i.amount_due)-paid;
    return `<option value="${i.id}" data-amount="${balance}">${safe(t?.full_name||"Tenant")} · ${money(balance)} · Due ${dateText(i.due_date)}</option>`;
  }).join("");
}
$("invoiceSelect").addEventListener("change",()=>{
  const op=$("invoiceSelect").selectedOptions[0];if(op?.dataset.amount)$("paymentAmount").value=op.dataset.amount;
});
$("paymentDate").value=new Date().toISOString().slice(0,10);
$("paymentForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!currentUser){message("Please sign in first.","error");return;}
  const invoiceId=$("invoiceSelect").value,amount=Number($("paymentAmount").value),date=$("paymentDate").value,method=$("paymentMethod").value;
  const inv=invoices.find(i=>i.id===invoiceId);if(!inv||amount<=0||!date||!method){message("Complete all payment fields.","error");return;}
  const previous=payments.filter(p=>p.invoice_id===invoiceId).reduce((s,p)=>s+Number(p.amount),0),balance=Number(inv.amount_due)-previous;
  if(amount>balance){message("Amount is greater than remaining balance "+money(balance),"error");return;}
  try{
    const {error:pe}=await db.from("payments").insert({invoice_id:invoiceId,amount,payment_date:date,payment_method:method,transaction_reference:$("transactionReference").value.trim()||null,notes:$("paymentNotes").value.trim()||null,recorded_by:currentUser.id});
    if(pe)throw pe;
    const status=previous+amount>=Number(inv.amount_due)?"paid":"partially_paid";
    const {error:ue}=await db.from("rent_invoices").update({status}).eq("id",invoiceId);if(ue)throw ue;
    $("paymentForm").reset();$("paymentDate").value=new Date().toISOString().slice(0,10);
    await loadAllData();message("Payment recorded successfully.");
  }catch(err){message("Could not record payment: "+err.message,"error");}
});
function renderPayments(){
  $("paymentsTable").innerHTML=payments.map(p=>{
    const inv=invoices.find(i=>i.id===p.invoice_id),a=agreements.find(x=>x.id===inv?.agreement_id),t=tenantForAgreement(a);
    return `<tr><td>${safe(t?.full_name||"Tenant")}</td><td>${money(p.amount)}</td><td>${dateText(p.payment_date)}</td><td>${safe(methodText(p.payment_method))}</td><td><button class="table-action" data-receipt="${p.id}">WhatsApp receipt</button></td></tr>`;
  }).join("")||'<tr><td colspan="5">No payments recorded.</td></tr>';
  document.querySelectorAll("[data-receipt]").forEach(b=>b.addEventListener("click",()=>sendReceipt(b.dataset.receipt)));
}
function sendReceipt(id){
  const p=payments.find(x=>x.id===id),inv=invoices.find(x=>x.id===p?.invoice_id),a=agreements.find(x=>x.id===inv?.agreement_id),t=tenantForAgreement(a),f=flatForAgreement(a);
  if(!t?.phone){message("Tenant phone is missing.","error");return;}
  let phone=t.phone.replace(/\D/g,"");if(phone.startsWith("0"))phone="92"+phone.slice(1);
  if(!phone.startsWith("92")){message("Check the Pakistani phone number.","error");return;}
  const msg=["ABDUL MALIK APARTMENTS","RENT PAYMENT RECEIPT","Tenant: "+t.full_name,"Apartment: "+(f?.flat_number||""),"Amount: "+money(p.amount),"Date: "+p.payment_date,"Method: "+methodText(p.payment_method),"Thank you."].join("\n");
  window.open("https://wa.me/"+phone+"?text="+encodeURIComponent(msg),"_blank","noopener");
}
