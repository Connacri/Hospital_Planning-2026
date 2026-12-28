# Règles Métier — Hospital Planning 2026

> Établissement Hospitalier d'Aïn El Türck — Dr. Medjber Tami (Service de Rhumatologie)  
> Document de référence complet des règles métier réellement implémentées dans l'application, prêt à être repris dans un autre projet.

---

## 1. Catégories du personnel & régimes horaires

Chaque agent (`StaffEntity`) appartient à l'une des **4 catégories** suivantes :

| Code catégorie | Intitulé | Régime horaire | Regroupement par équipe |
|---|---|---|---|
| `medical` | Personnel Médical | `08h-16h` | Aucun |
| `paramedical_day` | Personnel Paramédical de Jour | `08h-16h` | Aucun |
| `paramedical_guard` | Personnel Paramédical de Garde | `16h` (cycle 5 jours) | Équipes `A`, `B`, `C`, `D`, `E` |
| `hygiene` | Agents d'Hygiène | `12h` (alternance 1/2) | Aucun |

### Hiérarchie de tri par grade (`getGradeRank`)
- **Médical** : `chef` (1) → `prof` / `maître` / `docent` (2) → `spécialiste` / `praticien` (3) → `résident` (4) → `généraliste` (5) → autres (6).
- **Paramédical & Hygiène** : `surveillant` / `cadre` / `chef` (1) → `isp` / `spécialisé` / `sage-femme` (2) → `ide` / `diplômé` (3) → `ats` / `aide-soignant` (4) → `hygiène` / `agent` (5) → autres (6).

---

## 2. Calendrier, week-ends & jours fériés (Algérie)

### Week-ends algériens
- Les week-ends officiels sont **Vendredi (`VEN`)** et **Samedi (`SAM`)**.
- Par défaut, les colonnes `VEN` et `SAM` sont marquées `isBlackColumn = true` et affichées **fond noir / texte blanc**.

### Jours fériés fixes algériens (`getAlgerianHolidaysForMonth`)
Pré-marqués automatiquement lors de la création d'un mois :
- **1er Janvier** : Nouvel An
- **12 Janvier** : Yennayer
- **1er Mai** : Fête du Travail
- **5 Juillet** : Fête de l'Indépendance et de la Jeunesse
- **1er Novembre** : Fête de la Révolution

*(Les jours fériés mobiles ou exceptionnels peuvent être ajoutés/retirés manuellement par l'utilisateur via la fenêtre Jours Fériés.)*

### Règles d'affichage & de priorité des jours fériés
1. **Libellé d'en-tête** : dans la case du jour, tout jour férié affiche **uniquement `FER`** (en majuscules, en blanc).
2. **Coloration de colonne** : **toute la colonne** d'un jour férié (en-tête + toutes les cellules de la colonne, ainsi que toute cellule contenant `F`) est affichée en **rouge plein (`bg-red-600`) avec texte blanc gras**, à l'écran, à l'impression et dans l'export PDF.
3. **Priorité sur le week-end** : si un jour férié tombe un **Vendredi ou Samedi**, la règle fériée **annule la couleur noire** du week-end — la colonne entière passe en **rouge / texte blanc (`FER`)**.
4. **Impact automatique sur les affectations (`setHolidays`)** :
   - **Personnel médical (`08h-16h`) et paramédical jour (`08h-16h`)** :
     - Ajout du jour férié → la cellule devient **`F`** (sauf si l'agent est déjà en congé : `C`, `CA`, `CM`, `MAT`, `REC`, `CSS`, `MIS`, `AT`, `AA`, `CP`, `Congé de Maternité`, ou couvert par un congé maternité fusionné).
     - Retrait du jour férié → une cellule `F` redevient **`RE`** si c'est un week-end (`isBlackColumn`), sinon **`N`**.
   - **Équipes de garde (`paramedical_guard`) et agents d'hygiène (`hygiene`)** : leurs cycles continus de présence ne sont **pas** écrasés automatiquement par `setHolidays`.

---

## 3. Cycles de travail & continuité mathématique multi-mois

Le repère mathématique interne (offset `0`) est fixé au **01/10/2026** uniquement pour calculer la continuité des cycles (ce n'est **pas** une base de données officielle).  
Pour tout nouveau mois `(year, monthIndex)` :
```text
cumulativeOffsetDays = nombre de jours écoulés entre le 01/10/2026 et le 01/<mois>/<année>
```

### A. Personnel `08h-16h` (`medical` & `paramedical_day`)
Pour chaque jour du mois :
1. Si `col.isHoliday` → **`F`**
2. Sinon si `col.isBlackColumn` (`VEN`/`SAM`) → **`RE`**
3. Sinon (`DIM`–`JEU`) → **`N`** (Normal)

### B. Personnel de Garde `16h` (`paramedical_guard`)
- **Ordre de rotation par défaut** : `['A', 'D', 'B', 'E', 'C']` (modifiable par l'utilisateur).
- **Cycle strict de 5 jours** : `['Jour', 'Nuit', 'RE', 'RE', 'RE']`.
- Formule continue multi-mois pour une équipe d'index `teamIndex` :
  ```text
  absoluteDay = (day - 1) + cumulativeOffsetDays
  phase = ((absoluteDay - teamIndex) % 5 + 5) % 5
  valeur = cycle[phase]
  ```
- **Exception historique initiale (Octobre 2026, offset 0)** : surcharge spécifique `specialBouazizOverride` qui force `RE` du J9 au J13.

### C. Agents d'Hygiène `12h` (`hygiene`)
- **Alternance continue 1 jour sur 2** : **`N`** / **`RE`**.
- Selon la parité (`landscapeOrder % 2 === 1` commence par `N`, sinon par `RE`) :
  ```text
  absoluteDay = (day - 1) + cumulativeOffsetDays
  isShift = (absoluteDay % 2 === 0)
  ```
- Aucune double garde consécutive possible grâce à la continuité inter-mois.

---

## 4. Types de congés, codes & légende

### Codes par défaut (`DEFAULT_LEAVE_TYPES`)
| Code | Libellé | Système | Couleur |
|---|---|---|---|
| `G` | Garde | Oui | `#0284c7` |
| `RE` | Récupération | Oui | `#059669` |
| `C` | Congé Annuel | Non | `#d97706` |
| `F` | Férié | Oui | `#dc2626` |
| `CM` | Congé Maladie | Non | `#e11d48` |
| `Congé de Maternité` | Congé de Maternité (fusionné) | Non | `#ec4899` |
| `N` | Normal | Oui | `#475569` |

### Présélections rapides dans « Poser un congé »
`C` (Congé Annuel), `CM` (Congé Maladie), `MAT` (Congé Maternité — durée auto **98 jours**), `REC` (Récupération), `CSS` (Congé Sans Solde), `MIS` (Mission / Stage), `AT` (Accident du Travail), `AA` (Autorisation d'Absence), `CP` (Congé Paternité / Excep.).

### Détection d'un agent en congé (`isStaffOnLeaveOnDay`)
- Un agent est considéré **en activité de travail (hors congé)** si la cellule vaut : `Jour`, `Nuit`, `RE`, `G`, `N`, `F` ou vide.
- Il est considéré **en congé** s'il est couvert par `maternityLeave` (`startDay <= day <= endDay`) ou si la cellule contient tout autre code de congé.

### Règles de pose & continuité multi-mois
1. **Deux modes de saisie de dates** :
   - **Début + Nombre de jours** : la date de fin est calculée automatiquement (`fin = début + durée - 1`, bornée de `1` à `365` jours).
   - **Date à Date** : sélection par début puis fin (si l'utilisateur clique une date antérieure au début, l'intervalle est automatiquement réordonné).
2. **Durées rapides proposées** : `7j`, `15j`, `21j`, `30j (1 mois)`, `31j (1 mois)`, `98j (Maternité)`.
3. **Mention officielle O.B.S Portrait** : générée automatiquement au format `du JJ/MM/AAAA au JJ/MM/AAAA` (modifiable manuellement).
4. **Fusion horizontale des cellules en Paysage (`isMergedSpan`)** :
   - **Décochée par défaut** pour **tous** les types de congés (y compris les congés longs ≥ 15 jours).
   - **Cochée automatiquement uniquement** pour le **congé de maternité** (`MAT` / libellé contenant « maternité »).
   - L'utilisateur reste libre de la cocher ou décocher manuellement.
5. **Continuité automatique multi-mois (`calculateMonthDateOverlap`)** :
   - Les congés sont stockés avec des dates ISO absolues (`startDate`, `endDate`, `durationDays`).
   - Lors de la création ou de l'ouverture d'un mois suivant, tout congé qui chevauche ce mois est **automatiquement reporté** sur la plage correspondante (`startDay`..`endDay`), y compris la plage fusionnée si applicable.
   - Si un congé déborde sur le mois suivant, l'interface propose un bouton direct **« Valider & Créer <Mois suivant> »**.
6. **Sécurité de suppression** :
   - Le retrait d'un congé du mois actif ou la suppression d'un enregistrement exige une **confirmation en 2 temps** (sans popup native `window.confirm`).

---

## 5. Alertes réglementaires & conflits (`RegulatoryAlertsModal`)

Quatre contrôles automatiques sont exécutés sur le planning du mois :

| Type d'alerte | Sévérité | Règle exacte |
|---|---|---|
| `double_guard` | Haute (`high`) | Un agent en garde de nuit (`NUIT`, ou `G` en `paramedical_guard`) le jour `J` ne doit pas enchaîner une 2ème garde de nuit le jour `J+1`. |
| `missing_rest` | Moyenne (`medium`) | Toute garde de nuit le jour `J` doit être suivie de `RE` / `R` (ou congé `C` / `CM`) le jour `J+1`. |
| `understaffed` | Moyenne (`medium`) | Un jour comptant au moins 1 agent `paramedical_guard` en garde de nuit (`N` ou `NUIT`) mais **moins de 2 agents** déclenche une alerte de sous-effectif. |
| `leave_conflict` (Maternité) | Haute (`high`) | Une activité `N` ou `JOUR` programmée pendant une période `maternityLeave` active est signalée comme conflit. |
| `leave_conflict` (Équipe) | Haute (`high`) | **Chevauchement de congés** : dès que **≥ 2 membres d'une même équipe de garde** (`A`–`E`) sont simultanément en congé le même jour, une alerte est émise dans le modal et directement sur la grille. |

---

## 6. Compteurs & équité des gardes (`GuardStatsModal`)

Pour chaque agent :
- **Gardes Nuit (`nuitCount`)** : codes `N`, `NUIT`, `G`.
- **Gardes Week-end (`weekendGuardCount`)** : gardes nuit tombant un jour `isBlackColumn` (`VEN`/`SAM`).
- **Repos (`reCount`)** : codes `RE`, `R`.
- **Services Jour (`jourCount`)** : codes `JOUR`, `J`, `12H`.
- **Congés (`congeCount`)** : codes `C`, `CM`, `M`, `F` ou contenant `CONGÉ`.
- **Total activités (`totalServices`)** : toute cellule non vide différente de `RE` et `R`.
- Export **CSV UTF-8 avec BOM** (séparateur `;`) pour ouverture directe dans Excel.

---

## 7. Modificatifs, notes & signatures par page

- **7 documents gérés** :
  - Portrait (`pdf1Page1` Médecins, `pdf1Page2` Liste médical, `pdf1Page3` Paramédical)
  - Paysage (`pdf2Page1` Médical 08h-16h, `pdf2Page2` Paramédical 08h-16h, `pdf2Page3` Garde 16h, `pdf2Page5` Hygiène 12h)
- **Modificatif** : globale (`isModificatif`) ou surchargeable individuellement par tableau (`modificatifOverrides`). Quand actif, **`(Modificatif)`** apparaît en gras dans le titre du tableau concerné.
- **Signatures** : configurables globalement ou individuellement par page (`signaturesByPage`).
- **Notes N.B.** : ciblables par tableau ou sur tous les tableaux (`tableNotes`, `documentNotes`).
- **Statuts de validation** : `draft` (Document Provisoire), `reviewed` (Vérifié Surveillance), `approved_service` (Validé Chef de Service — défaut), `approved_direction` (Certifié Direction Générale).

---

## 8. Mise en page A4, zones d'impression & export PDF

1. **Dimensions strictes A4** :
   - **Portrait** : `210 mm × 297 mm`, marges internes strictes **`1,27 cm` (`12,7 mm`)** sur les 4 côtés (zone imprimable `184,6 mm × 271,6 mm`).
   - **Paysage** : `297 mm × 210 mm`, marges internes strictes **`1,27 cm` (`12,7 mm`)** sur les 4 côtés (zone imprimable `271,6 mm × 184,6 mm`).
   - `@page { margin: 0; size: auto; }` afin que le padding CSS définisse exactement la zone d'impression.
2. **Bas de page épurés** :
   - Aucun bloc de certification QR (« CERTIFICATION OFFICIELLE / E.H. AÏN EL TÜRCK / Validé Chef de Service / Mois ») dans les bas de page des PDF.
   - `showQrCode` est désactivé par défaut (`false`).
   - Le cachet circulaire optionnel reste disponible à la demande.
3. **Alignement horizontal des dates** :
   - Les dates de bas de tableau (`cityDatePortrait` / `cityDateLandscape`) sont **alignées à droite exactement sur la fin horizontale du tableau** (`pr-0`, `w-full`, `whitespace-nowrap`).
   - En Paysage, la légende peut se replier proprement (`min-w-0 flex-1`) sans jamais repousser la date hors de la zone d'impression.
4. **Export PDF vectoriel éditable (`exportDirectPdf`)** :
   - Les PDF générés utilisent du **texte vectoriel natif** (Helvetica), des rectangles vectoriels et des bordures vectorielles dédupliquées : ils sont sélectionnables et modifiables dans les éditeurs PDF externes (Acrobat, LibreOffice Draw, Word, etc.).
   - L'export respecte strictement la zone d'impression réelle (marges `1,27 cm`) et l'alignement CSS (`left`, `center`, `right`). Les dates alignées à droite sont ancrées au bord droit réel du tableau (`tableRightMm`) pour éviter tout débordement lié à la largeur d'Helvetica par rapport à Barlow Condensed.
   - Si un libellé en Helvetica dépasse sa cellule ou la zone d'impression, la taille de police est automatiquement ajustée à la baisse (minimum `4,5 pt`).
   - Les textes en arabe et les SVG complexes (cachet circulaire) sont rasterisés en PNG haute résolution pour préserver les ligatures et courbes.
   - En cas d'erreur de rendu vectoriel, un secours raster (`html2canvas-pro` en JPEG) prend le relais.
5. **Éléments exclus de l'impression / export** : tout bouton ou bloc marqué `.no-print`, `[data-no-print="true"]`, `.table-action-toolbar`, `.quick-actions-menu` ou `.leave-picker-dropdown` est strictement masqué avant mesure et export.

---

## 9. Persistance & synchronisation des données (Supabase)

- **Source de vérité unique** : Supabase PostgreSQL + WebSocket **Realtime** (aucune base locale IndexedDB / LocalStorage métier).
- **Règle d'or de la base officielle** : la **base officielle est toujours la dernière sauvegarde enregistrée dans Supabase**. Il n'existe **aucune base officielle codée en dur** (plus de réinitialisation ni de pré-chargement « Octobre 2026 »), et le démarrage ne pousse jamais de données fictives ou figées pour écraser ou initialiser la base.
- **Tables utilisées** :
  - `objectbox_sync_snapshots` (enveloppe JSONB canonique atomique : config, personnel, congés globaux, historique des mois, archives mensuelles, statut de validation)
  - `hospital_config` (configuration relationnelle singleton `id = 1`)
  - `staff_members` (liste du personnel avec suppression des agents retirés)
  - `staff_leaves` (congés globaux, synchronisation best-effort)
- **Sécurité côté navigateur** : seules les clés publiques (`anon` ou `sb_publishable_...`) sont acceptées ; toute clé `sb_secret_` est bloquée.
- **Anti-conflits & résilience** :
  - File d'écriture séquentielle avec anti-rebond (`350 ms`).
  - Identifiant de session (`__originSessionId`) pour ignorer ses propres échos Realtime.
  - Fallback polling discret (`8 s`) si le WebSocket Realtime est bloqué.
  - **Tolérance aux écarts de schéma (`PGRST204`)** : si une colonne optionnelle (ex. `staff_count`) est absente du cache de schéma distant PostgREST, elle est automatiquement retirée du payload avant nouvelle tentative (les colonnes critiques `id` et `snapshot_data` restent protégées).
  - Proxy same-origin `/api/supabase` prioritaire pour éviter les erreurs CORS / iframe, avec bascule automatique en appel direct si absent.
