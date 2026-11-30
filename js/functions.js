// ==========================================
// DONNÉES ET CONFIGURATION
// ==========================================
const STORAGE_KEY = "monPlanningV1";
let draggedItem = null;

// --- Format des heures
// 7 h      → 7
// 7 h 10   → 7 + 10 / 60
// 7 h 15   → 7.25
// 7 h 20   → 7 + 20 / 60
// 7 h 30   → 7.5
// 7 h 45   → 7.75

// Valeurs par défaut
const defaultTypes = [
  {
    id: "repos",
    name: "Repos",
    color: "#e2f5dd",
    hours: 0,
    protected: true,
    excludeFromHours: true
  },
  {
    id: "matin",
    name: "M4 (Matin)",
    color: "#dce8f5",
    hours: 7
  },
  {
    id: "garde",
    name: "Garde 4",
    color: "#fce5cc",
    hours: 7
  },
  {
    id: "rh",
    name: "RH",
    color: "#dcefe1",
    hours: 7
  },
  {
    id: "rtt",
    name: "RTT",
    color: "#c3c4df",
    hours: 7
  },
  {
    id: "hr",
    name: "HR",
    color: "#e0bade",
    hours: 7
  },
  {
    id: "rf",
    name: "RF",
    color: "#f5e0f7",
    hours: 7
  }
];

let state = {
  startDate: "2026-11-01",
  endDate: "2026-12-31",
  types: structuredClone(defaultTypes),
  days: {}
};

let currentMonth = new Date(2026, 10, 1);
let selectedDate = null;


// ==========================================
// OUTILS GÉNÉRAUX
// ==========================================
const $ = id => document.getElementById(id);

function dateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-");
}

function parseDate(value) {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function addDays(date, amount) {
  const result = new Date(date);
  result.setDate(result.getDate() + amount);

  return result;
}

function monday(date) {
  const result = new Date(date);
  result.setHours(0, 0, 0, 0);
  result.setDate(
    result.getDate() - (result.getDay() + 6) % 7
  );
  return result;
}

// --- Formatage des heures ---
function formatHours(decimalHours) {
  const totalMinutes = Math.round(decimalHours * 60);

  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;

  return `${h}:${String(m).padStart(2, "0")}`;
}

// --- Convertir une saisie en heures décimales
function parseDuration(value) {
  const input = String(value).trim();

  if (!input) return null;

  // Accepte 7, 7:20, 7h20, 7H20
  const match = input.match(/^(\d+)\s*(?:(?::|h)\s*(\d{1,2}))?$/i);

  if (!match) return NaN;

  const hours = Number(match[1]);
  const minutes = Number(match[2] || 0);

  if (minutes > 59) return NaN;

  return hours + minutes / 60;
}

// --- Convertir les heures décimales en affichage lisible
function formatDuration(decimalHours) {
  const totalMinutes = Math.round((decimalHours || 0) * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  if (minutes === 0) {
    return `${hours} h`;
  }

  return `${hours} h ${String(minutes).padStart(2, "0")} min`;
}

// --- Affichage normalisé dans les champs de durée
function formatInputDuration(decimalHours) {
  const totalMinutes = Math.round(decimalHours * 60);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  return `${hours}h${String(minutes).padStart(2, "0")}`;
}

// --- Sécuriser la suppression des types de journée
function ensureProtectedTypes() {
  const protectedDefaults = defaultTypes.filter(
    type => type.protected
  );

  protectedDefaults.forEach(defaultType => {
    let existing = state.types.find(
      type => type.id === defaultType.id
    );

    if (!existing) {
      state.types.push(structuredClone(defaultType));
    } else {
      existing.protected = true;
      existing.excludeFromHours = true;

      if (existing.hours == null) {
        existing.hours = 0;
      }
    }
  });
}

// ==========================================
// SAUVEGARDE LOCALE
// ==========================================
function save() {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify(state)
    );

    console.log("Planning sauvegardé :", state);

  } catch (error) {
    console.error("Erreur de sauvegarde locale :", error);
    alert("Impossible de sauvegarder le planning sur cet appareil.");
  }
}

function load() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);

    if (!saved) {
      console.log("Aucune sauvegarde trouvée.");
      return;
    }

    const data = JSON.parse(saved);

    if (
      !data ||
      !Array.isArray(data.types) ||
      !data.days ||
      typeof data.days !== "object" ||
      Array.isArray(data.days)
    ) {
      throw new Error("Structure de sauvegarde invalide.");
    }

    state = {
      startDate: data.startDate || "2026-11-01",
      endDate: data.endDate || "2026-12-31",

      types: data.types.map(type => ({
        id: type.id,
        name: type.name,
        color: type.color,
        hours: Number.isFinite(type.hours) && type.hours >= 0
          ? type.hours
          : undefined,
        protected: type.protected === true,
        excludeFromHours: type.excludeFromHours === true
      })),

      days: data.days
    };

    console.log("Planning chargé :", state);

  } catch (error) {
    console.error("Erreur de chargement :", error);
  }
}

// ==========================================
// INITIALISATION
// ==========================================
function init() {
  load();
  ensureProtectedTypes();

  // Afficher le mois actuel au démarrage
  currentMonth = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1
  );

  renderAll();
}

function renderAll() {
  renderCalendar();
  renderTypes();
  renderLegend();
  renderStats();
}

// ==========================================
// GESTION DE LA PÉRIODE
// ==========================================
function changeMonth(amount) {
  currentMonth = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + amount,
    1
  );
  clearDaySelection();
  renderCalendar();
  renderStats();
}

function clearDaySelection() {
  selectedDate = null;
  document.querySelectorAll(".day.editing").forEach(day => {
    day.classList.remove("editing");
  });
}


// ==========================================
// GÉNÉRATION DU CALENDRIER
// ==========================================
function renderCalendar() {
  const calendar = $("calendar");

  calendar.innerHTML = "";

  $("monthTitle").textContent =
    currentMonth.toLocaleDateString("fr-FR", {
      month: "long",
      year: "numeric"
    });

  const weekdays = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"];

  weekdays.forEach(day => {
    const el = document.createElement("div");
    el.className = "weekday";
    el.textContent = day;
    calendar.appendChild(el);
  });

  const first = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth(),
    1
  );

  const startGrid = monday(first);

  const lastDay = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + 1,
    0
  );

  const endGrid = monday(lastDay);
  endGrid.setDate(endGrid.getDate() + 6);

  const totalDays = Math.round(
    (endGrid - startGrid) / 86400000
  ) + 1;

  for (let i = 0; i < totalDays; i++) {

    const date = addDays(startGrid, i);
    const key = dateKey(date);
    const inMonth = date.getMonth() === currentMonth.getMonth();

    const cell = document.createElement("div");
    cell.className = "day";

    if (!inMonth) {
      cell.classList.add("outside");
    }

    if (date.getDay() === 0 || date.getDay() === 6) {
      cell.classList.add("weekend");
    }

    // Numéro du jour
    const number = document.createElement("div");
    number.className = "day-number";
    number.textContent = date.getDate();

    cell.appendChild(number);

    // Récupération des données
    const dayData = state.days[key] || {
      type: "",
      note: ""
    };

    // Liste des types de journées
    const select = document.createElement("select");
    select.setAttribute("aria-label", "Poste du " + key);

    const empty = document.createElement("option");
    empty.value = "";
    empty.textContent = "Vide";

    select.appendChild(empty);
    state.types.forEach(type => {
      const option = document.createElement("option");
      option.value = type.id;
      option.textContent = type.name;

      select.appendChild(option);
    });

    select.value = dayData.type || "";

    // Couleur sur toute la case
    const selectedType = state.types.find(
      t => t.id === dayData.type
    );

    cell.style.backgroundColor = selectedType?.color;

    // Couleur du select pour l'impression
    select.style.setProperty("--day-color", selectedType?.color);

    // Modification du type de journée
    select.addEventListener("change", () => {
      state.days[key] ??= {
        type: "",
        note: ""
      };

      state.days[key].type = select.value;

      if (!state.days[key].type && !state.days[key].note) {
        delete state.days[key];
      }
      save();
      renderCalendar();
      renderStats();
    });

    cell.appendChild(select);

    // Zone de note
    const noteInput = document.createElement("textarea");

    noteInput.className = "day-note-input";
    noteInput.placeholder = "Ajouter une note...";
    noteInput.value = dayData.note || "";
    noteInput.setAttribute("aria-label", "Note du " + key);
    noteInput.rows = 2;

    // Empêcher la propagation du clic
    noteInput.addEventListener("click", event => {
      event.stopPropagation();
    });

    // Sélection visuelle de la journée
    noteInput.addEventListener("focus", () => {

      document.querySelectorAll(".day.editing").forEach(day => {
        day.classList.remove("editing");
      });

      cell.classList.add("editing");
      selectedDate = key;
    });

    // Enregistrement automatique de la note
    noteInput.addEventListener("input", () => {
      state.days[key] ??= {
        type: "",
        note: ""
      };

      state.days[key].note = noteInput.value;

      if (!state.days[key].type && !state.days[key].note) {
        delete state.days[key];
      }
      save();
    });

    cell.appendChild(noteInput);

    // Cliquer sur la case permet de saisir directement une note
    cell.addEventListener("click", event => {
      if (
        event.target.tagName !== "SELECT" &&
        event.target.tagName !== "TEXTAREA"
      ) {
        noteInput.focus();
      }
    });
    calendar.appendChild(cell);
  }
}


// ==========================================
// GESTION DES TYPES DE JOURNÉES
// ==========================================
function renderTypes() {
  const container = $("typesList");
  container.innerHTML = "";

  state.types.forEach(type => {
    const item = document.createElement("div");
    item.className = "type-item";

    // Poignée de déplacement
    const dragHandle = document.createElement("span");
    dragHandle.className = "type-drag-handle";
    dragHandle.innerHTML = "<i class='fa-solid fa-grip-vertical'></i>";
    dragHandle.title = "Maintenir pour déplacer";
    dragHandle.draggable = true;

    // Début du déplacement
    dragHandle.addEventListener("dragstart", event => {
      draggedItem = item;
      item.classList.add("dragging");

      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", type.id);
    });

    // Fin du déplacement
    dragHandle.addEventListener("dragend", () => {
      item.classList.remove("dragging");

      // Récupérer le nouvel ordre
      const orderedIds = Array.from(container.children)
        .map(el => el.dataset.typeId);

      state.types.sort(
        (a, b) => orderedIds.indexOf(a.id) - orderedIds.indexOf(b.id)
      );

      draggedItem = null;

      save();
      renderAll();
    });

    item.dataset.typeId = type.id;

    // Autoriser le déplacement au-dessus d'un autre type
    item.addEventListener("dragover", event => {
      event.preventDefault();

      if (!draggedItem || draggedItem === item) return;

      const rect = item.getBoundingClientRect();
      const middle = rect.top + rect.height / 2;

      if (event.clientY < middle) {
        container.insertBefore(draggedItem, item);
      } else {
        container.insertBefore(draggedItem, item.nextSibling);
      }
    });

    // Couleur
    const color = document.createElement("input");
    color.type = "color";
    color.value = type.color;
    color.title = "Modifier la couleur";

    color.addEventListener("input", () => {
      type.color = color.value;
      save();
      renderLegend();
      renderCalendar();
    });

    // Nom
    const nameContainer = document.createElement("div");
    nameContainer.className = "type-field";

    const nameLabel = document.createElement("label");
    nameLabel.textContent = "Nom du poste";

    const name = document.createElement("input");
    name.type = "text";
    name.value = type.name;

    name.addEventListener("change", () => {
      const newName = name.value.trim();

      if (!newName) {
        name.value = type.name;
        showToast("Le nom ne peut pas être vide.", "error");
        return;
      }

      const duplicate = state.types.some(t =>
        t.id !== type.id &&
        t.name.toLowerCase() === newName.toLowerCase()
      );

      if (duplicate) {
        name.value = type.name;
        showToast("Ce type de journée existe déjà.", "error");
        return;
      }

      type.name = newName;
      save();
      renderAll();
    });

    nameContainer.append(nameLabel, name);

    // Durée
    const hoursContainer = document.createElement("div");
    hoursContainer.className = "type-field";

    const hoursLabel = document.createElement("label");
    hoursLabel.textContent = "Durée (h:min)";

    const hours = document.createElement("input");
    hours.type = "text";
    hours.inputMode = "text";
    hours.placeholder = "Ex : 7h20";

    // Désactiver la durée pour les types exclus du calcul
    if (type.excludeFromHours) {
      hours.disabled = true;
      hours.placeholder = "Non applicable";
      hours.value = "";
      hours.style.backgroundColor = "#eef0f3";
      hours.style.color = "#9ba5b3";
      hours.style.cursor = "not-allowed";
    }

    hours.value = type.hours != null
      ? formatInputDuration(type.hours)
      : "";

    hours.addEventListener("change", () => {
      if (type.excludeFromHours) return;

      const value = hours.value.trim();

      if (value === "") {
        delete type.hours;
      } else {
        const parsed = parseDuration(value);

        if (!Number.isFinite(parsed)) {
          hours.value = type.hours != null
            ? formatInputDuration(type.hours)
            : "";

          showToast("Durée invalide. Exemple : 7h20", "error");
          return;
        }

        type.hours = parsed;
      }

      save();
      renderStats();
    });

    hoursContainer.append(hoursLabel, hours);

    // Suppression
    if (!type.protected) {
      const remove = document.createElement("button");

      remove.setAttribute("type", "button");
      remove.className = "danger";
      remove.textContent = "×";
      remove.title = "Supprimer";

      remove.onclick = function(event) {
        event.preventDefault();
        event.stopPropagation();

        openDeleteTypeModal(type.id);

        return false;
      };

      item.append(dragHandle, color, nameContainer, hoursContainer, remove);

    } else {
      item.append(dragHandle, color, nameContainer, hoursContainer);

      const lock = document.createElement("span");
      lock.className = "type_lock";
      lock.innerHTML = "<i class='fa-solid fa-lock'></i>";
      lock.title = "Type de journée obligatoire";
      lock.style.color = "#78869a";

      item.appendChild(lock);
    }

    container.appendChild(item);
  });
}

/* Ajout du type de journée */
function addType() {
  const name = $("newTypeName").value.trim();
  const color = $("newTypeColor").value;
  const durationValue = $("newTypeHours").value;

  if (!name) {
    showTypeError("<i class='fa-solid fa-circle-exclamation'></i> Veuillez renseigner le nom du poste.");
    return;
  }

  if (state.types.some(t =>
    t.name.toLowerCase() === name.toLowerCase()
  )) {
    showTypeError("Ce type de journée existe déjà.");
    return;
  }

  let hours;

  if (durationValue.trim() !== "") {
    hours = parseDuration(durationValue);

    if (!Number.isFinite(hours)) {
      showTypeError("Durée invalide. Exemple : 7h20, 7:20 ou 7H20.");
      return;
    }
  }

  clearTypeError();

  state.types.push({
    id: "type-" + Date.now(),
    name,
    color,
    hours
  });

  $("newTypeName").value = "";
  $("newTypeHours").value = "";

  save();
  renderAll();

  showToast("Type de journée ajouté !", "success");
}

// ==========================================
// MODAL : SUPPRESSION TYPE DE JOURNÉE
// ==========================================
let pendingDeleteTypeId = null;

function openDeleteTypeModal(typeId) {
  pendingDeleteTypeId = typeId;
  $("deleteTypeModal").showModal();
}

function cancelDeleteType() {
  pendingDeleteTypeId = null;
  $("deleteTypeModal").close();
}

function confirmDeleteType() {
  if (!pendingDeleteTypeId) return;
  const typeId = pendingDeleteTypeId;
  state.types = state.types.filter(t => t.id !== typeId);

  Object.keys(state.days).forEach(key => {
    if (state.days[key].type === typeId) {
      state.days[key].type = "";
    }

    if (!state.days[key].type && !state.days[key].note) {
      delete state.days[key];
    }
  });
  pendingDeleteTypeId = null;

  save();
  renderAll();
  $("deleteTypeModal").close();

  showToast("Type de journée supprimé.", "success");
}

// Fermeture en cliquant sur l'arrière-plan
$("deleteTypeModal").addEventListener("click", event => {
  if (event.target === $("deleteTypeModal")) {
    cancelDeleteType();
  }
});

// Nettoyage après fermeture
$("deleteTypeModal").addEventListener("close", () => {
  pendingDeleteTypeId = null;
});


// ==========================================
// LÉGENDE
// ==========================================
function renderLegend() {
  const legend = $("legend");
  legend.innerHTML = "";

  state.types.forEach(type => {
    const item = document.createElement("div");
    item.className = "legend-item";

    const color = document.createElement("div");
    color.className = "legend-color";
    color.style.backgroundColor = type.color;

    const label = document.createElement("span");

    label.textContent = type.name;
    item.append(color, label);
    legend.appendChild(item);
  });
}

// ==========================================
// STATISTIQUES
// ==========================================
function renderStats() {
  const stats = $("stats");
  const statsHours = $("stats_hours");

  stats.innerHTML = "";
  statsHours.innerHTML = "";

  // Premier jour affiché
  const firstDay = monday(
    new Date(
      currentMonth.getFullYear(),
      currentMonth.getMonth(),
      1
    )
  );

  // Dernier jour du mois
  const lastDay = new Date(
    currentMonth.getFullYear(),
    currentMonth.getMonth() + 1,
    0
  );

  // Dernier jour affiché
  const lastGridDay = monday(lastDay);
  lastGridDay.setDate(lastGridDay.getDate() + 6);

  // Journées de la grille
  const gridDays = Object.entries(state.days).filter(([key]) => {
    const date = parseDate(key);
    return date >= firstDay && date <= lastGridDay;
  });

  // NOMBRE DE JOURNÉES PAR TYPE
  state.types.forEach(type => {

    const count = gridDays.filter(
      ([key, day]) => day.type === type.id
    ).length;

    const item = document.createElement("div");
    item.className = "stat";

    const number = document.createElement("span");
    number.className = "stat-number";
    number.textContent = count;

    const label = document.createElement("span");
    label.className = "stat-label";
    label.textContent = type.name;

    item.append(number, label);
    stats.appendChild(item);
  });

  // HEURES PAR TYPE DE JOURNÉE
  statsHours.innerHTML = "";
  let totalMinutes = 0;

  // Création du tableau
  const table = document.createElement("table");
  table.className = "hours-table";

  const tbody = document.createElement("tbody");
  state.types.filter(type => !type.excludeFromHours).forEach(type => {
    const count = gridDays.filter(
      ([key, day]) => day.type === type.id
    ).length;

    const durationMinutes = Math.round((type.hours || 0) * 60);
    const typeTotalMinutes = type.excludeFromHours ? 0 : count * durationMinutes;

    totalMinutes += typeTotalMinutes;

    const row = document.createElement("tr");

    // Nom du type à gauche
    const nameCell = document.createElement("td");
    nameCell.textContent = type.name;

    // Heures à droite
    const hoursCell = document.createElement("td");
    hoursCell.textContent = formatDuration(typeTotalMinutes / 60);
    hoursCell.className = "hours-value";

    row.append(nameCell, hoursCell);
    tbody.appendChild(row);
  });

  table.appendChild(tbody);
  statsHours.appendChild(table);

  // TOTAL GÉNÉRAL
  const totalItem = document.createElement("div");
  totalItem.className = "stat stat-total-hours";

  const totalNumber = document.createElement("span");
  totalNumber.className = "stat-number";
  totalNumber.textContent = formatDuration(totalMinutes / 60);

  const totalLabel = document.createElement("span");
  totalLabel.className = "stat-label";
  totalLabel.textContent = "Total des heures";

  totalItem.append(totalNumber, totalLabel);
  statsHours.appendChild(totalItem);
}

// ==========================================
// EXPORTER LE PLANNING
// ==========================================
function exportJSON() {
  const data = JSON.stringify(state, null, 2);
  const blob = new Blob([data], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "mon-planning.json";

  link.click();
  URL.revokeObjectURL(url);
}

function triggerImport() {
  $("importFile").click();
}

// ==========================================
// IMPORTER UN PLANNING
// ==========================================
$("importFile").addEventListener(
  "change",
  async event => {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const imported = JSON.parse(
        await file.text()
      );

      // Vérification de la structure
      if (
        !imported ||
        typeof imported.startDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(imported.startDate) ||
        typeof imported.endDate !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(imported.endDate) ||
        imported.startDate > imported.endDate ||
        !Array.isArray(imported.types) ||
        !imported.types.every(t =>
          t &&
          typeof t.id === "string" &&
          typeof t.name === "string" &&
          /^#[0-9a-f]{6}$/i.test(t.color) &&
          (
            t.hours === undefined ||
            (
              typeof t.hours === "number" &&
              Number.isFinite(t.hours) &&
              t.hours >= 0
            )
          )
        ) ||
        new Set(imported.types.map(t => t.id)).size !== imported.types.length ||
        !imported.days ||
        typeof imported.days !== "object" ||
        Array.isArray(imported.days)
      ) {
        throw new Error("Format invalide");
      }

      // Vérification des journées
      for (const [key, day] of Object.entries(imported.days)) {
        if (
          !/^\d{4}-\d{2}-\d{2}$/.test(key) ||
          !day ||
          typeof day.type !== "string" ||
          typeof day.note !== "string" ||
          (
            day.type &&
            !imported.types.some(t => t.id === day.type)
          )
        ) {
          throw new Error("Données de journée invalides");
        }
      }

      // Demander confirmation avant remplacement
      openImportModal(imported);

    } catch (error) {
      console.error("Erreur d'importation :", error);
      showToast("Impossible de charger ce fichier JSON. Vérifie son contenu.", "error");
    } finally {
      event.target.value = "";
    }
  }
);


/* =====================================
   NOTIFICATIONS TOAST
===================================== */
function showToast(message, type = "success") {
  const container = $("toastContainer");

  // Chercher le modal actuellement ouvert
  const activeModal = document.querySelector("dialog[open]");

  // Déplacer le toast dans le modal si nécessaire
  if (activeModal) {
    activeModal.appendChild(container);
  } else {
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = "toast " + type;
  toast.textContent = message;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("removing");
    setTimeout(() => {
      toast.remove();
    }, 300);
  }, 3500);
}


/* =====================================
   MODALE DE CONFIRMATION IMPORTATION
===================================== */
let pendingImport = null;

function openImportModal(data) {
  pendingImport = data;
  $("importConfirmModal").showModal();
}

function cancelImport() {
  pendingImport = null;
  $("importConfirmModal").close();
}

function confirmImport() {
  if (!pendingImport) return;

  state = pendingImport;
  ensureProtectedTypes();

  pendingImport = null;
  currentMonth = parseDate(state.startDate);

  save();
  clearDaySelection();
  renderAll();

  $("importConfirmModal").close();
  showToast("Planning importé avec succès !", "success");
}

// Fermeture en cliquant sur l'arrière-plan
$("importConfirmModal").addEventListener("click", event => {
  if (event.target === $("importConfirmModal")) {
    cancelImport();
  }
});

// Nettoyer les données en cas de fermeture avec Échap
$("importConfirmModal").addEventListener("close", () => {
  pendingImport = null;
});


/* =====================================
   MODALE DES TYPES DE JOURNÉES
===================================== */
function openTypesModal() {
  clearTypeError();
  $("typesModal").showModal();
}

function closeTypesModal() {
  $("typesModal").close();
}

// Fermer en cliquant sur l'arrière-plan
$("typesModal").addEventListener("click", event => {
  if (event.target === $("typesModal")) {
    closeTypesModal();
  }
});

/* =====================================
   MESSAGE D'ERREUR DANS LE MODALE
===================================== */
function showTypeError(message) {
  const error = $("typeError");
  error.innerHTML = message;
  error.classList.add("active");
}

function clearTypeError() {
  const error = $("typeError");
  error.textContent = "";
  error.classList.remove("active");
}

// Effacer l'erreur dès que l'utilisateur modifie un champ
$("newTypeName").addEventListener("input", clearTypeError);


/* =====================================
   EXPORTATION PNG / JPG / PDF
===================================== */
async function exportCalendar(format) {
  const element = $("printArea");
  if (!element) return;
  try {

    // Capture du calendrier
    const canvas = await html2canvas(element, {
      scale: 2,
      backgroundColor: "#ffffff",
      useCORS: true,
      logging: false,

      onclone: clonedDocument => {

        // Supprimer les éléments non imprimables
        clonedDocument.querySelectorAll(".no-print").forEach(el => {
          el.style.display = "none";
        });

        const clonedArea = clonedDocument.getElementById("printArea");

        if (clonedArea) {
          clonedArea.style.background = "#ffffff";
        }
      }
    });

    const filename = "planning-" +
      $("monthTitle").textContent
        .trim()
        .replace(/\s+/g, "-");

    // EXPORT PNG
    if (format === "png") {
      const link = document.createElement("a");
      link.download = filename + ".png";
      link.href = canvas.toDataURL("image/png");
      link.click();
    }

    // EXPORT JPG
    else if (format === "jpg") {
      const link = document.createElement("a");
      link.download = filename + ".jpg";
      link.href = canvas.toDataURL("image/jpeg", 0.95);
      link.click();
    }

    // EXPORT PDF
    else if (format === "pdf") {
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: "landscape",
        unit: "mm",
        format: "a4"
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 10;
      const availableWidth = pageWidth - margin * 2;
      const availableHeight = pageHeight - margin * 2;

      const ratio = Math.min(
        availableWidth / canvas.width,
        availableHeight / canvas.height
      );

      const imageWidth = canvas.width * ratio;
      const imageHeight = canvas.height * ratio;

      const x = (pageWidth - imageWidth) / 2;
      const y = (pageHeight - imageHeight) / 2;

      pdf.addImage(
        canvas.toDataURL("image/png"),
        "PNG",
        x,
        y,
        imageWidth,
        imageHeight
      );

      pdf.save(filename + ".pdf");
    }

  } catch (error) {
    console.error("Erreur d'exportation :", error);
    alert("Une erreur est survenue pendant l'exportation.");
  }
}

/* =====================================
   RÉINITIALISATION DU PLANNING
===================================== */
function openResetModal() {
  $("resetModal").showModal();
}

function closeResetModal() {
  $("resetModal").close();
}

function confirmReset() {
  // Supprimer uniquement les données des journées
  state.days = {};
  save();

  // Nettoyer la sélection
  clearDaySelection();

  // Actualiser le calendrier et les statistiques
  renderAll();

  // Fermer la fenêtre
  closeResetModal();
}

// Fermer en cliquant sur l'arrière-plan
$("resetModal").addEventListener("click", event => {
  if (event.target === $("resetModal")) {
    closeResetModal();
  }
});


// ==========================================
// LANCEMENT DE L'APPLICATION
// ==========================================
init();
