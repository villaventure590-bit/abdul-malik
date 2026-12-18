
/* ==========================================
   ABDUL MALIK APARTMENTS
   Supabase owner dashboard
========================================== */

// Supabase project configuration
const SUPABASE_URL = "https://qtxfkgbmsrmgmxacwbwd.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_LDZgzxKtQNVPldVuu4QeqQ_MNIeHUzx";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_PUBLISHABLE_KEY
);

let flats = [];
let tenants = [];
let agreements = [];
let invoices = [];
let payments = [];

let agreementToEnd = null;

// Helpers
const $ = id => document.getElementById(id);

function money(value) {
  return "₨" + Number(value || 0).toLocaleString("en-PK");
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function showMessage(message, type = "success") {
  const element = $("appMessage");
  element.textContent = message;
  element.className = "message " + type;

  setTimeout(() => {
    element.textContent = "";
    element.className = "message";
  }, 5000);
}

function showLoginMessage(message, type = "error") {
  $("loginMessage").textContent = message;
  $("loginMessage").className = "message " + type;
}

function dateOnly(date) {
  if (!date) return "—";
  return new Date(date + "T00:00:00").toLocaleDateString("en-PK");
}

function getTenantName(agreement) {
  return agreement.tenants?.full_name || "Unknown tenant";
}

function getFlatNumber(agreement) {
  return agreement.flats?.flat_number ?? "—";
}

function getActiveAgreementForTenant(tenantId) {
  return agreements.find(a =>
    a.tenant_id === tenantId && a.status === "active"
  );
}

function getInvoiceRemaining(invoice) {
  const paid = payments
    .filter(p => p.invoice_id === invoice.id)
    .reduce((total, p) => total + Number(p.amount), 0);

  return Math.max(0, Number(invoice.amount_due) - paid);
}

/* ==========================================
   AUTHENTICATION
========================================== */

async function isAuthorized(userId) {
  const { data, error } = await db
    .from("admin_users")
    .select("user_id")
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error(error);
    return false;
  }

  return !!data;
}

async function enterDashboard(user) {
  const authorized = await isAuthorized(user.id);

  if (!authorized) {
    await db.auth.signOut();
    $("app").classList.add("hidden");
    $("loginScreen").classList.remove("hidden");
    showLoginMessage(
      "This account is not registered as an authorized owner."
    );
    return;
  }

  $("loginScreen").classList.add("hidden");
  $("app").classList.remove("hidden");

  $("todayDate").textContent = new Date().toLocaleDateString(
    "en-PK",
    { weekday: "long", day: "numeric", month: "long", year: "numeric" }
  );

  await loadAllData();
}

$("loginForm").addEventListener("submit", async event => {
  event.preventDefault();

  const email = $("loginEmail").value.trim();
  const password = $("loginPassword").value;

  showLoginMessage("Signing in...", "success");

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    showLoginMessage(error.message);
    return;
  }

  await enterDashboard(data.user);
});

$("logoutBtn").addEventListener("click", async () => {
  await db.auth.signOut();
  $("app").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
});

/* Restore saved login session */
async function restoreSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  if (data.session?.user) {
    await enterDashboard(data.session.user);
  }
}

/* ==========================================
   LOAD DATABASE DATA
========================================== */

async function loadAllData() {
  showMessage("Loading your property records...", "success");

  const results = await Promise.all([
    db.from("flats").select("*").order("flat_number"),
    db.from("tenants").select("*").order("created_at", { ascending: false }),
    db.from("rental_agreements")
      .select("*, tenants(*), flats(*)")
      .order("created_at", { ascending: false }),
    db.from("rent_invoices").select("*").order("due_date", { ascending: false }),
    db.from("payments").select("*").order("payment_date", { ascending: false })
  ]);

  const names = ["flats", "tenants", "agreements", "invoices", "payments"];

  for (let i = 0; i < results.length; i++) {
    if (results[i].error) {
      console.error(names[i], results[i].error);
      showMessage(
        "Could not load " + names[i] + ": " + results[i].error.message,
        "error"
      );
      return;
    }
  }

  flats = results[0].data || [];
  tenants = results[1].data || [];
  agreements = results[2].data || [];
  invoices = results[3].data || [];
  payments = results[4].data || [];

  renderEverything();
  showMessage("Your records are up to date.", "success");
}

/* ==========================================
   NAVIGATION
========================================== */

function openPage(pageName) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active-page");
  });

  document.querySelectorAll(".nav-link").forEach(button => {
    button.classList.remove("active");
  });

  const page = $("page-" + pageName);

  if (!page) return;

  page.classList.add("active-page");

  const navButton = document.querySelector(
    `.nav-link[data-page="${pageName}"]`
  );

  if (navButton) navButton.classList.add("active");

  const titles = {
    dashboard: ["Dashboard", "Welcome to your property management portal."],
    tenants: ["Active Tenants", "Manage your current residents."],
    former: ["Former Tenants", "View tenants whose rental agreements have ended."],
    flats: ["Apartments", "Manage your apartment availability."],
    agreements: ["Rental Agreements", "Review your rental agreement records."],
    payments: ["Rent Payments", "Record and review rent payments."]
  };

  $("pageTitle").textContent = titles[pageName][0];
  $("pageSubtitle").textContent = titles[pageName][1];
}

$("topNav").addEventListener("click", event => {
  const button = event.target.closest("[data-page]");
  if (button) openPage(button.dataset.page);
});

document.querySelectorAll("[data-goto]").forEach(button => {
  button.addEventListener("click", () => openPage(button.dataset.goto));
});

/* ==========================================
   RENDER EVERYTHING
========================================== */

function renderEverything() {
  renderDashboard();
  renderFlats();
  renderTenantTable();
  renderFormerTenants();
  renderAgreements();
  renderPayments();
  populateFlatOptions();
  populateInvoiceOptions();
}

function renderDashboard() {
  const occupied = flats.filter(f => f.status === "occupied").length;

  const activeTenantIds = new Set(
    agreements
      .filter(a => a.status === "active")
      .map(a => a.tenant_id)
  );

  const totalReceived = payments.reduce(
    (sum, payment) => sum + Number(payment.amount || 0),
    0
  );

  $("totalFlats").textContent = flats.length;
  $("occupiedFlats").textContent = occupied;
  $("activeTenants").textContent = activeTenantIds.size;
  $("totalPayments").textContent = money(totalReceived);

  $("dashboardFlats").innerHTML = flats.slice(0, 12).map(flat => `
    <div class="flat-card ${flat.status === "occupied" ? "occupied-flat" : "vacant-flat"}">
      <h4>Flat ${safe(flat.flat_number)}</h4>
      <span class="status ${safe(flat.status)}">${safe(flat.status)}</span>
    </div>
  `).join("") || `<p class="empty-state">No apartments found.</p>`;

  const recent = payments.slice(0, 5);

  $("recentPayments").innerHTML = recent.map(payment => {
    const invoice = invoices.find(i => i.id === payment.invoice_id);
    const agreement = agreements.find(a => a.id === invoice?.agreement_id);

    return `
      <div class="history-row">
        <strong>${safe(getTenantName(agreement || {}))}</strong>
        <span style="float:right">${money(payment.amount)}</span>
        <p class="muted">${dateOnly(payment.payment_date)}</p>
      </div>
    `;
  }).join("") || `<p class="empty-state">No payments recorded yet.</p>`;
}

/* ==========================================
   APARTMENTS
========================================== */

function renderFlats() {
  $("allFlats").innerHTML = flats.map(flat => {
    const agreement = agreements.find(a =>
      a.flat_id === flat.id && a.status === "active"
    );

    return `
      <article class="flat-card ${flat.status === "occupied" ? "occupied-flat" : "vacant-flat"}">
        <h4>Apartment ${safe(flat.flat_number)}</h4>
        <span class="status ${safe(flat.status)}">${safe(flat.status)}</span>
        <p>Monthly Rent: ${money(agreement?.monthly_rent || flat.monthly_rent)}</p>
        <p>Tenant: ${agreement ? safe(getTenantName(agreement)) : "No active tenant"}</p>
      </article>
    `;
  }).join("") || `<p class="empty-state">No apartments registered.</p>`;
}

function populateFlatOptions() {
  const available = flats.filter(f => f.status === "vacant");

  $("tenantFlat").innerHTML =
    `<option value="">Select vacant apartment</option>` +
    available.map(flat => `
      <option value="${flat.id}">Apartment ${safe(flat.flat_number)}</option>
    `).join("");
}

/* ==========================================
   ACTIVE TENANTS
========================================== */

function renderTenantTable() {
  const activeAgreements = agreements.filter(a => a.status === "active");

  $("tenantTable").innerHTML = activeAgreements.map(agreement => {
    const tenant = agreement.tenants || {};

    return `
      <tr>
        <td><strong>${safe(tenant.full_name)}</strong><br>
          <small>${safe(tenant.cnic || "")}</small>
        </td>
        <td>Flat ${safe(getFlatNumber(agreement))}</td>
        <td>${safe(tenant.phone)}</td>
        <td>${money(agreement.monthly_rent)}</td>
        <td>${dateOnly(agreement.start_date)}</td>
        <td>
          <div class="action-buttons">
            <button class="small-btn history-btn"
              data-history="${agreement.tenant_id}">History</button>
            <button class="small-btn end-btn"
              data-end="${agreement.id}">End Tenancy</button>
          </div>
        </td>
      </tr>
    `;
  }).join("") || `
    <tr><td colspan="6" class="empty-state">No active tenants found.</td></tr>
  `;
}

$("tenantTable").addEventListener("click", event => {
  const endButton = event.target.closest("[data-end]");
  const historyButton = event.target.closest("[data-history]");

  if (endButton) {
    openEndTenancy(endButton.dataset.end);
  }

  if (historyButton) {
    openTenantHistory(historyButton.dataset.history);
  }
});

/* Add tenant form visibility */
$("showTenantForm").addEventListener("click", () => {
  $("tenantForm").classList.toggle("hidden");
});

$("cancelTenantForm").addEventListener("click", () => {
  $("tenantForm").classList.add("hidden");
  $("tenantForm").reset();
});

/* Save tenant and agreement */
$("tenantForm").addEventListener("submit", async event => {
  event.preventDefault();

  const flatId = $("tenantFlat").value;

  if (!flatId) {
    showMessage("Please select a vacant apartment.", "error");
    return;
  }

  const selectedFlat = flats.find(f => f.id === flatId);

  if (!selectedFlat || selectedFlat.status !== "vacant") {
    showMessage("This apartment is no longer vacant. Refresh and try again.", "error");
    return;
  }

  const startDate = $("agreementStart").value;
  const endDate = $("agreementEnd").value;

  if (endDate && endDate < startDate) {
    showMessage("Agreement end date cannot be before start date.", "error");
    return;
  }

  const tenantData = {
    full_name: $("tenantName").value.trim(),
    father_name: $("fatherName").value.trim(),
    cnic: $("tenantCnic").value.trim(),
    phone: $("tenantPhone").value.trim(),
    address: $("currentAddress").value.trim()
  };

  const { data: tenant, error: tenantError } = await db
    .from("tenants")
    .insert(tenantData)
    .select()
    .single();

  if (tenantError) {
    showMessage("Tenant could not be saved: " + tenantError.message, "error");
    return;
  }

  const rent = Number($("monthlyRent").value);
  const deposit = Number($("securityDeposit").value || 0);

  const { data: agreement, error: agreementError } = await db
    .from("rental_agreements")
    .insert({
      tenant_id: tenant.id,
      flat_id: flatId,
      monthly_rent: rent,
      security_deposit: deposit,
      start_date: startDate,
      end_date: endDate || null,
      due_day: 10,
      status: "active"
    })
    .select()
    .single();

  if (agreementError) {
    showMessage(
      "Tenant saved, but agreement could not be saved. Contact your database administrator before retrying. " + agreementError.message,
      "error"
    );
    return;
  }

  const { error: flatError } = await db
    .from("flats")
    .update({ status: "occupied", monthly_rent: rent })
    .eq("id", flatId);

  if (flatError) {
    showMessage(
      "Agreement saved, but apartment status could not be updated: " + flatError.message,
      "error"
    );
    return;
  }

  $("tenantForm").reset();
  $("tenantForm").classList.add("hidden");

  showMessage("Tenant and rental agreement saved successfully.");
  await loadAllData();
});

/* ==========================================
   END TENANCY / ARCHIVE TENANT
========================================== */

function openEndTenancy(agreementId) {
  const agreement = agreements.find(a => a.id === agreementId);

  if (!agreement) return;

  agreementToEnd = agreementId;

  $("endTenancyText").textContent =
    `You are ending the tenancy of ${getTenantName(agreement)} in Apartment ${getFlatNumber(agreement)}.`;

  $("endTenancyModal").classList.remove("hidden");
}

$("cancelEndTenancy").addEventListener("click", () => {
  agreementToEnd = null;
  $("endTenancyModal").classList.add("hidden");
});

$("confirmEndTenancy").addEventListener("click", async () => {
  if (!agreementToEnd) return;

  const agreement = agreements.find(a => a.id === agreementToEnd);

  if (!agreement) return;

  const button = $("confirmEndTenancy");
  button.disabled = true;
  button.textContent = "Updating...";

  // First end the agreement. Old tenant, invoice and payment records remain.
  const { error: agreementError } = await db
    .from("rental_agreements")
    .update({ status: "ended" })
    .eq("id", agreementToEnd)
    .eq("status", "active");

  if (agreementError) {
    showMessage("Could not end tenancy: " + agreementError.message, "error");
    button.disabled = false;
    button.textContent = "Yes, End Tenancy";
    return;
  }

  // Check whether this apartment has another active agreement.
  const { data: otherAgreements, error: checkError } = await db
    .from("rental_agreements")
    .select("id")
    .eq("flat_id", agreement.flat_id)
    .eq("status", "active");

  if (checkError) {
    showMessage(
      "Agreement ended, but apartment status needs checking: " + checkError.message,
      "error"
    );
    button.disabled = false;
    button.textContent = "Yes, End Tenancy";
    $("endTenancyModal").classList.add("hidden");
    agreementToEnd = null;
    await loadAllData();
    return;
  }

  if (!otherAgreements || otherAgreements.length === 0) {
    const { error: flatError } = await db
      .from("flats")
      .update({ status: "vacant" })
      .eq("id", agreement.flat_id);

    if (flatError) {
      showMessage(
        "Agreement ended, but flat status could not be updated: " + flatError.message,
        "error"
      );
    }
  }

  $("endTenancyModal").classList.add("hidden");
  agreementToEnd = null;

  button.disabled = false;
  button.textContent = "Yes, End Tenancy";

  showMessage("Tenancy ended. Tenant history and payment records are preserved.");
  await loadAllData();
});

/* ==========================================
   FORMER TENANTS
========================================== */

function renderFormerTenants() {
  const formerAgreements = agreements.filter(a => a.status === "ended");

  $("formerTenantTable").innerHTML = formerAgreements.map(agreement => `
    <tr>
      <td><strong>${safe(getTenantName(agreement))}</strong></td>
      <td>Flat ${safe(getFlatNumber(agreement))}</td>
      <td>${money(agreement.monthly_rent)}</td>
      <td>${dateOnly(agreement.start_date)}</td>
      <td>${dateOnly(agreement.end_date)}</td>
      <td>
        <button class="small-btn history-btn"
          data-former-history="${agreement.tenant_id}">View History</button>
      </td>
    </tr>
  `).join("") || `
    <tr><td colspan="6" class="empty-state">No former tenants yet.</td></tr>
  `;
}

$("formerTenantTable").addEventListener("click", event => {
  const button = event.target.closest("[data-former-history]");
  if (button) openTenantHistory(button.dataset.formerHistory);
});

/* ==========================================
   TENANT PAYMENT HISTORY
========================================== */

function openTenantHistory(tenantId) {
  const tenant = tenants.find(t => t.id === tenantId);

  if (!tenant) return;

  const tenantAgreements = agreements.filter(a => a.tenant_id === tenantId);

  const agreementIds = tenantAgreements.map(a => a.id);

  const tenantInvoices = invoices.filter(i =>
    agreementIds.includes(i.agreement_id)
  );

  const tenantInvoiceIds = tenantInvoices.map(i => i.id);

  const tenantPayments = payments.filter(p =>
    tenantInvoiceIds.includes(p.invoice_id)
  );

  $("historyContent").innerHTML = `
    <div class="history-row">
      <strong>${safe(tenant.full_name)}</strong>
      <p>Phone: ${safe(tenant.phone)}</p>
      <p>CNIC: ${safe(tenant.cnic)}</p>
      <p>Address: ${safe(tenant.address || "—")}</p>
    </div>

    <h3 style="margin-top:20px;color:#101c35">Rental Agreements</h3>
    ${tenantAgreements.map(a => `
      <div class="history-row">
        <strong>Flat ${safe(getFlatNumber(a))}</strong>
        <p>Rent: ${money(a.monthly_rent)}</p>
        <p>Start: ${dateOnly(a.start_date)}</p>
        <p>End: ${dateOnly(a.end_date)}</p>
        <p>Status: ${safe(a.status)}</p>
      </div>
    `).join("") || `<p class="empty-state">No agreements found.</p>`}

    <h3 style="margin-top:20px;color:#101c35">Rent Invoices</h3>
    ${tenantInvoices.map(i => `
      <div class="history-row">
        <strong>${dateOnly(i.billing_month)}</strong>
        <p>Due: ${money(i.amount_due)}</p>
        <p>Status: ${safe(i.status)}</p>
      </div>
    `).join("") || `<p class="empty-state">No invoices found.</p>`}

    <h3 style="margin-top:20px;color:#101c35">Payments</h3>
    ${tenantPayments.map(p => `
      <div class="history-row">
        <strong>${money(p.amount)}</strong>
        <p>Date: ${dateOnly(p.payment_date)}</p>
        <p>Method: ${safe(p.payment_method)}</p>
        <p>Reference: ${safe(p.transaction_reference || "—")}</p>
      </div>
    `).join("") || `<p class="empty-state">No payments found.</p>`}
  `;

  $("historyModal").classList.remove("hidden");
}

$("closeHistory").addEventListener("click", () => {
  $("historyModal").classList.add("hidden");
});

/* ==========================================
   AGREEMENTS
========================================== */

function renderAgreements() {
  $("agreementTable").innerHTML = agreements.map(a => `
    <tr>
      <td><strong>${safe(getTenantName(a))}</strong></td>
      <td>Flat ${safe(getFlatNumber(a))}</td>
      <td>${money(a.monthly_rent)}</td>
      <td>${dateOnly(a.start_date)}</td>
      <td>${dateOnly(a.end_date)}</td>
      <td><span class="status ${a.status === "active" ? "occupied" : "ended"}">${safe(a.status)}</span></td>
    </tr>
  `).join("") || `
    <tr><td colspan="6" class="empty-state">No agreements found.</td></tr>
  `;
}

/* ==========================================
   PAYMENTS
========================================== */

function populateInvoiceOptions() {
  const unpaid = invoices.filter(i => getInvoiceRemaining(i) > 0);

  $("paymentInvoice").innerHTML =
    `<option value="">Select unpaid invoice</option>` +
    unpaid.map(invoice => {
      const agreement = agreements.find(a => a.id === invoice.agreement_id);
      const remaining = getInvoiceRemaining(invoice);

      return `
        <option value="${invoice.id}">
          ${safe(getTenantName(agreement || {}))} -
          Flat ${safe(getFlatNumber(agreement || {}))} -
          Remaining ${money(remaining)}
        </option>
      `;
    }).join("");
}

$("paymentInvoice").addEventListener("change", () => {
  const invoice = invoices.find(i => i.id === $("paymentInvoice").value);

  if (invoice) {
    $("paymentAmount").value = getInvoiceRemaining(invoice);
  }
});

$("paymentDate").value = new Date().toISOString().slice(0, 10);

function renderPayments() {
  $("paymentTable").innerHTML = payments.map(payment => {
    const invoice = invoices.find(i => i.id === payment.invoice_id);
    const agreement = agreements.find(a => a.id === invoice?.agreement_id);

    return `
      <tr>
        <td>${dateOnly(payment.payment_date)}</td>
        <td>${safe(getTenantName(agreement || {}))}</td>
        <td>Flat ${safe(getFlatNumber(agreement || {}))}</td>
        <td><strong>${money(payment.amount)}</strong></td>
        <td>${safe(payment.payment_method)}</td>
        <td>${safe(payment.transaction_reference || "—")}</td>
      </tr>
    `;
  }).join("") || `
    <tr><td colspan="6" class="empty-state">No payments recorded yet.</td></tr>
  `;
}

$("paymentForm").addEventListener("submit", async event => {
  event.preventDefault();

  const invoiceId = $("paymentInvoice").value;
  const invoice = invoices.find(i => i.id === invoiceId);

  if (!invoice) {
    showMessage("Please select an invoice.", "error");
    return;
  }

  const amount = Number($("paymentAmount").value);
  const remaining = getInvoiceRemaining(invoice);

  if (amount <= 0 || amount > remaining) {
    showMessage(
      "Payment must be greater than zero and cannot exceed the remaining balance of " + money(remaining),
      "error"
    );
    return;
  }

  const { data: userData } = await db.auth.getUser();

  const paymentData = {
    invoice_id: invoiceId,
    amount,
    payment_date: $("paymentDate").value,
    payment_method: $("paymentMethod").value,
    transaction_reference: $("transactionReference").value.trim() || null,
    notes: $("paymentNotes").value.trim() || null,
    recorded_by: userData.user?.id || null
  };

  const { error } = await db.from("payments").insert(paymentData);

  if (error) {
    showMessage("Payment could not be saved: " + error.message, "error");
    return;
  }

  const newPaid = amount + payments
    .filter(p => p.invoice_id === invoiceId)
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const newStatus = newPaid >= Number(invoice.amount_due)
    ? "paid"
    : "partially_paid";

  const { error: invoiceError } = await db
    .from("rent_invoices")
    .update({ status: newStatus })
    .eq("id", invoiceId);

  if (invoiceError) {
    showMessage(
      "Payment saved, but invoice status could not be updated: " + invoiceError.message,
      "error"
    );
  } else {
    showMessage("Payment recorded successfully.");
  }

  $("paymentForm").reset();
  $("paymentDate").value = new Date().toISOString().slice(0, 10);

  await loadAllData();
});

/* ==========================================
   START APPLICATION
========================================== */

restoreSession();
