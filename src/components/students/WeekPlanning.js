import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  ButtonBase,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material';
import toast from 'react-hot-toast';
import { alpha } from '@mui/material/styles';
import { green, orange } from '@mui/material/colors';
import useSessionState from '../../js/useSessionState';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import VideocamOutlinedIcon from '@mui/icons-material/VideocamOutlined';
import MeetingRoomOutlinedIcon from '@mui/icons-material/MeetingRoomOutlined';
import CheckIcon from '@mui/icons-material/Check';
import RoomsDialog from './RoomsDialog';
import { weekToXlsx, downloadBlob } from '../../js/planningXlsx';

const BASE_URL = process.env.REACT_APP_BASE_URL;

const KIND_LABEL = {
  regular: null,
  supplementaire: 'Séance supplémentaire',
  remplacement: 'Remplacement',
  pause: 'Pause',
};

// Détail / Charge / Salles in the theme's primary colour (cyan), like the
// other buttons of the site
const TOGGLE = {
  color: 'primary.main',
  borderColor: 'primary.main',
  '&.Mui-selected': { bgcolor: 'primary.main', color: '#fff' },
  '&.Mui-selected:hover': { bgcolor: 'primary.dark' },
};

// Exceptional sessions and replacements stand out: coloured chip and row tint
const KIND_COLOR = { supplementaire: 'secondary', remplacement: 'warning', pause: 'default' };
const KIND_TINT = {
  supplementaire: 'rgba(156, 39, 176, 0.08)',
  remplacement: 'rgba(237, 108, 2, 0.10)',
};

const DAY_FORMAT ={ weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' };
const dateLabel = (s) => new Date(`${s}T12:00:00Z`).toLocaleDateString('fr-FR', DAY_FORMAT);
const shift = (s, n) => {
  const d = new Date(`${s}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

// Rows of the week as a CSV file (opened in a spreadsheet)
const toCsv = (week) => {
  const head = ['Jour', 'Date', 'Début', 'Fin', 'Élève', 'Tuteur', 'Matières', 'Lieu', 'Salle', 'Type', 'Remarque'];
  const lines = [head];
  week.days.forEach((d) =>
    d.rows.forEach((r) =>
      lines.push([
        d.day,
        d.date,
        r.start,
        r.end,
        r.student,
        r.tutor,
        r.subjects.join(', '),
        r.remote ? 'À distance' : r.place,
        r.room_label || '',
        KIND_LABEL[r.kind] || '',
        r.remark,
      ])
    )
  );
  return lines
    .map((l) => l.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';'))
    .join('\r\n');
};

const download = (name, text) => {
  const blob = new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
};

// Rows of a day grouped by slot (same start and end): several pairs on the
// same slot are shown together under one heading
const slotGroups = (rows) => {
  const groups = [];
  const sorted = [...rows].sort(
    (a, b) => String(a.start).localeCompare(String(b.start)) || String(a.end).localeCompare(String(b.end)) || a.student.localeCompare(b.student)
  );
  for (const r of sorted) {
    const key = `${r.start}-${r.end}`;
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.rows.push(r);
    else groups.push({ key, start: r.start, end: r.end, rows: [r] });
  }
  return groups;
};

// Load of the week: sessions per slot and per day, without the pairs (pauses
// left out). Slots sorted by start time.
const weekLoad = (week) => {
  const slots = new Map();
  week.days.forEach((d, i) =>
    d.rows.forEach((r) => {
      if (r.kind === 'pause') return;
      const key = `${r.start}-${r.end}`;
      if (!slots.has(key))
        slots.set(key, {
          start: r.start,
          end: r.end,
          counts: Array(7).fill(0),
          // Of which remote sessions, per day
          remote: Array(7).fill(0),
          // Student of each session, per day (first name and initial)
          students: Array.from({ length: 7 }, () => []),
          // Past sessions only: held, absent (or cancelled), missing (nothing recorded)
          status: Array.from({ length: 7 }, () => ({ held: 0, absent: 0, missing: 0 })),
        });
      const s = slots.get(key);
      s.counts[i] += 1;
      if (r.remote) s.remote[i] += 1;
      s.students[i].push(r.student);
      if (r.status) s.status[i][r.status] += 1;
    })
  );
  const list = [...slots.values()].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const totals = week.days.map((_, i) => list.reduce((n, s) => n + s.counts[i], 0));
  const hasStatus = list.some((s) => s.status.some((x) => x.held + x.absent + x.missing > 0));
  return { slots: list, totals, total: totals.reduce((n, x) => n + x, 0), hasStatus };
};

// Colours of the status of a past session: held (green), absent or cancelled
// (red), missing (grey, striped)
const STATUS_BAR = {
  held: { label: 'Tenue', sx: { bgcolor: green[600] } },
  absent: { label: 'Absente ou annulée', sx: { bgcolor: 'error.main' } },
  missing: {
    label: 'Non renseignée',
    sx: { backgroundImage: 'repeating-linear-gradient(-45deg, #9e9e9e 0 3px, #fff 3px 6px)' },
  },
};

// Bar under a count of a past slot: one part per status, its width the number of sessions
const StatusBar = ({ status }) => (
  <Stack direction="row" sx={{ height: 5, mt: 0.5, borderRadius: 1, overflow: 'hidden', bgcolor: 'action.hover' }}>
    {['held', 'absent', 'missing'].map((k) =>
      status[k] ? <Box key={k} sx={{ flex: status[k], ...STATUS_BAR[k].sx }} title={`${STATUS_BAR[k].label} : ${status[k]}`} /> : null
    )}
  </Stack>
);

// Legend of the status bars, under the load table
const StatusLegend = () => (
  <Stack direction="row" flexWrap="wrap" alignItems="center" gap={2} sx={{ mt: 1.5 }}>
    {['held', 'absent', 'missing'].map((k) => (
      <Stack key={k} direction="row" alignItems="center" gap={0.75}>
        <Box sx={{ width: 16, height: 8, borderRadius: 0.5, ...STATUS_BAR[k].sx }} />
        <Typography variant="caption">{STATUS_BAR[k].label}</Typography>
      </Stack>
    ))}
    <Typography variant="caption" color="text.secondary">
      Jours passés seulement
    </Typography>
  </Stack>
);

// Load per room: one line per room used during the week, one column per day.
// Each cell lists the slots booked in that room (warning and conflict kept).
const roomGrid = (week) =>
  (week.rooms || [])
    .map((room) => ({
      room,
      days: week.days.map((d) =>
        slotGroups(d.rows.filter((r) => r.room_id === room.id && !r.remote && r.kind !== 'pause')).map((g) => ({
          ...g,
          conflict: g.rows.some((r) => r.room_conflict),
          warning: g.rows.some((r) => r.room_warning),
        }))
      ),
    }))
    .filter((line) => line.days.some((cells) => cells.length));

// Sessions of each day without a room yet
const unassignedCounts = (week) => week.days.map((d) => d.rows.filter((r) => r.needs_room).length);

// Column headers of the load tables: small, uppercase, muted
const HEAD_CELL = { color: 'text.secondary', fontSize: '0.72rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.4, whiteSpace: 'nowrap' };
const dayNumber = (s) => String(Number(s.slice(8, 10)));

// Load card, same look as the room cards: green edge, tint deeper with the
// number of sessions in the slot (the theme's success green)
const loadCard = (n, peak) => ({
  px: 1,
  py: 0.5,
  borderRadius: 1,
  borderLeft: `3px solid ${green[500]}`,
  bgcolor: alpha(green[500], 0.08 + 0.3 * (n / peak)),
});

// Colour of a slot of the room view by its number of pairs (1, 2, 3, 4 and more)
// Green family, as the buttons and the Charge view (orange and red stay for the alerts)
const BINOME_TONE = {
  1: { bg: green[50], text: 'text.primary', label: '1 binôme' },
  2: { bg: green[200], text: 'text.primary', label: '2 binômes' },
  3: { bg: green[500], text: '#fff', label: '3 binômes' },
  4: { bg: green[800], text: '#fff', label: '4 binômes et plus' },
};
const toneOf = (n) => BINOME_TONE[Math.min(n, 4)];

// Zebra stripes (colour and white) on the right half of a box: the alert of a slot
const zebra = (color) => ({
  backgroundImage: `repeating-linear-gradient(-45deg, ${color} 0 4px, #fff 4px 8px)`,
  backgroundSize: '50% 100%',
  backgroundPosition: 'right center',
  backgroundRepeat: 'no-repeat',
});

// Slot card of the room view: its colour gives the number of pairs; the alert
// is a zebra on the right half (orange at the alert threshold, red when full)
const slotCard = (t, g) => {
  const tone = toneOf(g.rows.length);
  // Lighter orange than the theme's warning, so that it differs clearly from the red
  const alert = g.conflict ? t.palette.error.main : g.warning ? orange[300] : null;
  return {
    mb: 0.5,
    px: 1,
    // Text stays on the left half when the zebra is there
    pr: alert ? '50%' : 1,
    py: 0.5,
    borderRadius: 1,
    bgcolor: tone.bg,
    color: tone.text,
    ...(alert && zebra(alert)),
  };
};

// Legend of the room view: one swatch per number of pairs, then the two alerts
const RoomLegend = () => (
  <Stack direction="row" flexWrap="wrap" alignItems="center" gap={2} sx={{ mb: 1.5 }}>
    {[1, 2, 3, 4].map((n) => (
      <Stack key={n} direction="row" alignItems="center" gap={0.75}>
        <Box sx={{ width: 16, height: 16, borderRadius: 0.5, bgcolor: BINOME_TONE[n].bg, border: '1px solid', borderColor: 'divider' }} />
        <Typography variant="caption">{BINOME_TONE[n].label}</Typography>
      </Stack>
    ))}
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={(t) => ({ width: 16, height: 16, borderRadius: 0.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', ...zebra(orange[300]) })} />
      <Typography variant="caption">Seuil d’alerte</Typography>
    </Stack>
    <Stack direction="row" alignItems="center" gap={0.75}>
      <Box sx={(t) => ({ width: 16, height: 16, borderRadius: 0.5, bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', ...zebra(t.palette.error.main) })} />
      <Typography variant="caption">Salle pleine</Typography>
    </Stack>
  </Stack>
);

// Sheet opened by a tap on a session, or on the grey header of a slot: the room
// of these sessions in one tap. Each room shows how many other sessions of the
// slot already use it, and turns red or orange near its capacity or alert threshold.
const RoomSheet = ({ sheet, rooms, onChoose, onAcceptSuggestions, onClose }) => {
  const { rows, dayRows } = sheet;
  const targets = rows.filter((r) => !r.remote && r.kind !== 'pause');
  const first = rows[0];
  const sites = [...new Set(rooms.map((x) => x.site))];
  const suggested = targets.filter((r) => r.suggested_room_id);
  const current = targets.length && targets.every((r) => r.room_id === targets[0].room_id) ? targets[0].room_id : null;
  // Other sessions of this slot in each room (these ones left out)
  const busy = (roomId) =>
    dayRows.filter((r) => r.room_id === roomId && r.start === first.start && !r.remote && r.kind !== 'pause' && !targets.includes(r)).length;
  // The pair: student and tutor
  const pair = (r) => [r.student, r.tutor].filter(Boolean).join(' · ');
  const title = targets.length > 1 ? `${first.start}–${first.end} · ${targets.length} séances` : pair(targets[0] || first);
  const subtitle =
    targets.length > 1
      ? `${dateLabel(first.date)} · ${targets.map(pair).join(' ; ')}`
      : `${first.start}–${first.end} · ${dateLabel(first.date)}`;
  return (
    <>
      <DialogTitle component="div" sx={{ pb: 1 }}>
        <Typography variant="h6" component="div" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
          {title}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {subtitle}
        </Typography>
      </DialogTitle>
      <DialogContent sx={{ pt: 0.5 }}>
        {suggested.length > 0 && (
          <Box sx={{ p: 1.5, mb: 2, borderRadius: 2, border: '1px dashed', borderColor: 'info.main', bgcolor: (t) => alpha(t.palette.info.main, 0.06) }}>
            <Typography variant="caption" sx={{ color: 'info.main', fontWeight: 600 }}>
              Proposition de la semaine précédente
            </Typography>
            <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {targets.length === 1 ? first.suggested_room_label : `${suggested.length} séances ont une proposition`}
              </Typography>
              <Button size="small" variant="contained" color="info" onClick={() => onAcceptSuggestions(targets)}>
                Accepter
              </Button>
            </Stack>
          </Box>
        )}
        {sites.map((site) => (
          <Box key={site} sx={{ mb: 1.5 }}>
            <Typography variant="overline" color="text.secondary" sx={{ lineHeight: 2 }}>
              {site}
            </Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))', gap: 1 }}>
              {rooms
                .filter((x) => x.site === site)
                .map((x) => {
                  const selected = x.id === current;
                  const others = busy(x.id);
                  const after = others + targets.length;
                  const conflict = after > x.capacite;
                  const warning = !conflict && !!x.seuil_alerte && after >= x.seuil_alerte;
                  return (
                    <ButtonBase
                      key={x.id}
                      onClick={() => onChoose(targets, String(x.id))}
                      sx={(t) => ({
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        textAlign: 'left',
                        gap: 0.25,
                        minHeight: 68,
                        p: 1.25,
                        borderRadius: 2,
                        border: 1.5,
                        borderStyle: 'solid',
                        borderColor: selected ? 'primary.main' : 'divider',
                        bgcolor: selected ? 'primary.main' : 'background.paper',
                        color: selected ? '#fff' : 'text.primary',
                        '&:hover': { borderColor: 'primary.main', bgcolor: selected ? 'primary.dark' : alpha(t.palette.primary.main, 0.06) },
                      })}>
                      <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ width: '100%' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700 }}>
                          {x.name}
                        </Typography>
                        {selected && <CheckIcon fontSize="small" />}
                      </Stack>
                      <Typography variant="caption" sx={{ opacity: 0.8 }}>
                        {x.capacite} place{x.capacite > 1 ? 's' : ''}
                      </Typography>
                      {others > 0 && (
                        <Typography
                          variant="caption"
                          sx={{
                            fontWeight: 600,
                            color: selected ? '#fff' : conflict ? 'error.main' : warning ? 'warning.main' : 'text.secondary',
                          }}>
                          {others} déjà à ce créneau{conflict ? ' · trop' : warning ? ' · seuil' : ''}
                        </Typography>
                      )}
                    </ButtonBase>
                  );
                })}
            </Box>
          </Box>
        ))}
        <Button fullWidth color="inherit" onClick={() => onChoose(targets, '')} sx={{ mt: 0.5 }}>
          Aucune salle
        </Button>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </>
  );
};

// Planning of one week: a block per day, one line per expected session
const WeekPlanning = () => {
  const [from, setFrom] = useState(null);
  // 'detail': one block per day with the pairs; 'charge': the load table only
  const [view, setView] = useSessionState('planning.view', 'charge');
  const [week, setWeek] = useState(null);
  const [error, setError] = useState(false);
  const [roomsOpen, setRoomsOpen] = useState(false);
  // Sessions opened by a tap: { rows, dayRows } (rows of one slot, or one session)
  const [sheet, setSheet] = useState(null);
  // Détail: only the sessions still without a room
  const [onlyTodo, setOnlyTodo] = useSessionState('planning.todo', false);
  const shownRows = (d) => (onlyTodo ? d.rows.filter((r) => r.needs_room) : d.rows);

  useEffect(() => {
    setWeek(null);
    setError(false);
    axios
      .get(`${BASE_URL}/admin/binomes/planning`, { params: from ? { from } : {} })
      .then(({ data }) => {
        setWeek(data);
        if (!from) setFrom(data.from);
      })
      .catch(() => setError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from]);

  const current = from || week?.from;

  // Reloads the week without clearing the screen (after a room is chosen)
  const refresh = () =>
    axios
      .get(`${BASE_URL}/admin/binomes/planning`, { params: { from: current } })
      .then(({ data }) => setWeek(data))
      .catch(() => toast.error('Le planning n’a pas pu être actualisé'));

  // The room of some sessions; '' clears it. Sent together, then the week is
  // reloaded once (the conflicts are recomputed by the server).
  // `value` is a room id as a string, '' to clear, or a function of the session
  const saveRooms = (rows, value) =>
    Promise.all(
      rows.map((r) => {
        const v = typeof value === 'function' ? value(r) : value;
        return axios.put(`${BASE_URL}/admin/session-rooms`, {
          binome_id: r.binome_id,
          date: r.date,
          start_time: r.start,
          room_id: v === '' || v == null ? null : Number(v),
        });
      })
    )
      .then(refresh)
      .catch((err) => toast.error(err.response?.data?.error || 'La salle n’a pas pu être enregistrée'));

  const openSheet = (rows, dayRows) => setSheet({ rows, dayRows });

  // Room chosen in the sheet, for these sessions (pauses and remote ones left out)
  const choose = (rows, value) => {
    setSheet(null);
    const targets = rows.filter((r) => !r.remote && r.kind !== 'pause');
    if (targets.length) saveRooms(targets, value);
  };

  // Each session takes its own suggested room
  const acceptSuggestions = (rows) => {
    setSheet(null);
    const list = rows.filter((r) => r.suggested_room_id && !r.remote && r.kind !== 'pause');
    if (list.length) saveRooms(list, (r) => String(r.suggested_room_id));
  };

  // The rooms of the week before, for the pairs that have one (kept when set)
  const copyPrevious = () =>
    axios
      .post(`${BASE_URL}/admin/session-rooms/copy`, { from: current })
      .then(({ data }) => {
        toast.success(data.copied ? `${data.copied} salle${data.copied > 1 ? 's' : ''} reprise${data.copied > 1 ? 's' : ''}` : 'Rien à reprendre : aucune salle la semaine précédente');
        return refresh();
      })
      .catch(() => toast.error('Les salles n’ont pas pu être reprises'));

  return (
    <Box>
      <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} sx={{ mb: 2 }} className="no-print">
        <Button size="small" variant="outlined" startIcon={<ChevronLeftIcon />} onClick={() => setFrom(shift(current, -7))} disabled={!current}>
          Semaine précédente
        </Button>
        <TextField
          size="small"
          type="date"
          label="Lundi de la semaine"
          value={current || ''}
          onChange={(e) => e.target.value && setFrom(e.target.value)}
          InputLabelProps={{ shrink: true }}
        />
        <Button size="small" variant="outlined" endIcon={<ChevronRightIcon />} onClick={() => setFrom(shift(current, 7))} disabled={!current}>
          Semaine suivante
        </Button>
        <ToggleButtonGroup
          size="small"
          exclusive
          value={view}
          onChange={(e, v) => v && setView(v)}
          aria-label="Affichage du planning">
          <ToggleButton value="detail" sx={TOGGLE}>Détail</ToggleButton>
          <ToggleButton value="charge" sx={TOGGLE}>Charge</ToggleButton>
          <ToggleButton value="salles" sx={TOGGLE}>Salles</ToggleButton>
        </ToggleButtonGroup>
        <Box sx={{ flexGrow: 1 }} />
        {view === 'detail' && (
          <Button size="small" variant={onlyTodo ? 'contained' : 'outlined'} disabled={!week} onClick={() => setOnlyTodo(!onlyTodo)}>
            À définir seulement{week ? ` (${unassignedCounts(week).reduce((n, x) => n + x, 0)})` : ''}
          </Button>
        )}
        {view === 'detail' && (
          <Button size="small" variant="outlined" disabled={!week} onClick={copyPrevious}>
            Reprendre les salles de la semaine précédente
          </Button>
        )}
        <Button size="small" variant="contained" disabled={!week} onClick={() => download(`planning-${week.from}.csv`, toCsv(week))}>
          Exporter en CSV
        </Button>
        <Button
          size="small"
          variant="contained"
          color="success"
          disabled={!week}
          onClick={async () => downloadBlob(`planning-${week.from}.xlsx`, await weekToXlsx(week))}>
          Exporter en Excel
        </Button>
        <Button size="small" variant="outlined" onClick={() => setRoomsOpen(true)}>
          Gérer les salles
        </Button>
        <Button size="small" variant="outlined" disabled={!week} onClick={() => window.print()}>
          Imprimer
        </Button>
      </Stack>

      {error && <Alert severity="error">Le planning de la semaine n’a pas pu être chargé.</Alert>}
      {!error && !week && <Typography variant="body2">Chargement…</Typography>}

      {week && (
        <>
          <Typography variant="body2" sx={{ mb: 2 }}>
            <b>
              {week.total} séance{week.total > 1 ? 's' : ''} prévue{week.total > 1 ? 's' : ''}
            </b>{' '}
            du {dateLabel(week.from)} au {dateLabel(week.to)}. Séances attendues d’après les créneaux des binômes actifs : rien n’est enregistré ici.
          </Typography>
          {view === 'detail' && week.days.map((d) => (
            <Paper key={d.date} variant="outlined" sx={{ mb: 2, p: 2 }}>
              <Stack direction="row" alignItems="center" gap={1} sx={{ mb: 1 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600, textTransform: 'capitalize' }}>
                  {dateLabel(d.date)}
                </Typography>
                {d.off && <Chip size="small" label={d.off} color="warning" variant="outlined" />}
              </Stack>
              {d.rows.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Aucune séance prévue.
                </Typography>
              ) : shownRows(d).length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  Rien à définir pour ce jour.
                </Typography>
              ) : (
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small" sx={{ tableLayout: 'fixed', minWidth: 900, '& .MuiTableCell-root': { py: 0.5 } }}>
                    <TableHead>
                      <TableRow>
                        <TableCell sx={{ width: '13%' }}>Horaire</TableCell>
                        <TableCell sx={{ width: '13%' }}>Élève</TableCell>
                        <TableCell sx={{ width: '14%' }}>Tuteur</TableCell>
                        <TableCell sx={{ width: '13%' }}>Matières</TableCell>
                        <TableCell sx={{ width: '9%' }}>Lieu</TableCell>
                        <TableCell sx={{ width: '19%' }}>Salle</TableCell>
                        <TableCell sx={{ width: '19%' }}>Remarque</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {slotGroups(shownRows(d)).map((g) => {
                        const shared = g.rows.length > 1;
                        return (
                          <React.Fragment key={`${d.date}-${g.key}`}>
                            {shared && (
                              <TableRow>
                                <TableCell
                                  colSpan={7}
                                  onClick={() => openSheet(g.rows, d.rows)}
                                  sx={{
                                    bgcolor: 'action.hover',
                                    color: 'primary.main',
                                    fontWeight: 600,
                                    fontSize: '0.78rem',
                                    py: '2px !important',
                                    borderBottom: 0,
                                    cursor: 'pointer',
                                  }}>
                                  {g.start}–{g.end} · {g.rows.filter((r) => r.kind !== 'pause').length} séance{g.rows.filter((r) => r.kind !== 'pause').length > 1 ? 's' : ''}
                                  {g.rows.some((r) => r.kind === 'pause') && ` · ${g.rows.filter((r) => r.kind === 'pause').length} en pause`}
                                </TableCell>
                              </TableRow>
                            )}
                            {g.rows.map((r, i) => (
                              <TableRow
                                key={`${r.binome_id}-${r.kind}-${i}`}
                                sx={(t) => ({
                                  opacity: r.kind === 'pause' ? 0.6 : 1,
                                  bgcolor: KIND_TINT[r.kind],
                                  // Bar drawn inside the cell: no shift of the columns
                                  ...(shared && { '& > td:first-of-type': { boxShadow: `inset 4px 0 0 ${t.palette.primary.main}` } }),
                                })}>
                                <TableCell sx={{ whiteSpace: 'nowrap' }}>
                                  {`${r.start}–${r.end}`}
                                  {KIND_LABEL[r.kind] && (
                                    <Chip
                                      size="small"
                                      label={KIND_LABEL[r.kind]}
                                      color={KIND_COLOR[r.kind]}
                                      sx={{ ml: 1, fontWeight: 600 }}
                                    />
                                  )}
                                </TableCell>
                                <TableCell>{r.student}</TableCell>
                                <TableCell>{r.tutor}</TableCell>
                                <TableCell>{r.subjects.join(', ')}</TableCell>
                                <TableCell>{r.remote ? 'À distance' : r.place}</TableCell>
                                <TableCell>
                                  {r.remote || r.kind === 'pause' ? (
                                    <Typography variant="body2" color="text.disabled">—</Typography>
                                  ) : (
                                    <Chip
                                      size="small"
                                      onClick={() => openSheet([r], d.rows)}
                                      color={r.room_conflict ? 'error' : r.room_warning ? 'warning' : r.suggested_room_label ? 'info' : r.needs_room ? 'warning' : 'primary'}
                                      variant={r.room_id ? 'filled' : 'outlined'}
                                      label={
                                        r.room_label ||
                                        (r.suggested_room_label ? `Proposée : ${r.suggested_room_label}` : r.needs_room ? 'À définir' : 'Aucune')
                                      }
                                      aria-label={`Salle de ${r.student} le ${r.date}`}
                                      sx={{ maxWidth: '100%', fontSize: '0.8rem', cursor: 'pointer' }}
                                      title="Appuyez pour choisir la salle"
                                    />
                                  )}
                                </TableCell>
                                <TableCell>
                                  {(r.room_conflict || r.room_warning) && (
                                    <Typography
                                      component="span"
                                      variant="body2"
                                      title={r.room_conflict_with.join(', ')}
                                      sx={{ fontWeight: 600, whiteSpace: 'nowrap', color: r.room_conflict ? 'error.main' : 'warning.main' }}>
                                      {r.room_count}/{(week.rooms || []).find((x) => x.id === r.room_id)?.capacite ?? '?'}
                                    </Typography>
                                  )}
                                  {(r.room_conflict || r.room_warning) && r.remark && ' · '}
                                  {r.remark}
                                </TableCell>
                              </TableRow>
                            ))}
                          </React.Fragment>
                        );
                      })}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Paper>
          ))}
          {/* Bottom sheet on phones, centred card on larger screens */}
          <Dialog
            open={!!sheet}
            onClose={() => setSheet(null)}
            fullWidth
            maxWidth="sm"
            sx={{ '& .MuiDialog-container': { alignItems: { xs: 'flex-end', sm: 'center' } } }}
            PaperProps={{
              sx: {
                width: '100%',
                m: { xs: 0, sm: 2 },
                borderRadius: { xs: '16px 16px 0 0', sm: 3 },
                maxHeight: { xs: '85vh', sm: '80vh' },
              },
            }}>
            {sheet && (
              <RoomSheet
                sheet={sheet}
                rooms={week.rooms || []}
                onChoose={choose}
                onAcceptSuggestions={acceptSuggestions}
                onClose={() => setSheet(null)}
              />
            )}
          </Dialog>
          {view === 'charge' && (() => {
            const load = weekLoad(week);
            const peak = Math.max(1, ...load.slots.flatMap((s) => s.counts));
            return (
              <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
                <Stack direction="row" alignItems="baseline" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Charge de la semaine
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Séances par créneau et par jour · pauses non comptées
                  </Typography>
                </Stack>
                <Stack direction="row" flexWrap="wrap" alignItems="center" gap={2} sx={{ mb: 1.5 }}>
                  <Stack direction="row" alignItems="center" gap={0.75}>
                    <MeetingRoomOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography variant="caption">Sur site</Typography>
                  </Stack>
                  <Stack direction="row" alignItems="center" gap={0.75}>
                    <VideocamOutlinedIcon sx={{ fontSize: 16, color: 'text.secondary' }} />
                    <Typography variant="caption">À distance</Typography>
                  </Stack>
                </Stack>
                {load.hasStatus && <StatusLegend />}
                {load.slots.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    Aucune séance cette semaine.
                  </Typography>
                ) : (
                  <Box sx={{ overflowX: 'auto' }}>
                    <Table
                      size="small"
                      sx={{
                        tableLayout: 'fixed',
                        minWidth: 560,
                        '& .MuiTableCell-root': { borderColor: 'divider', verticalAlign: 'top' },
                        '& .MuiTableBody-root .MuiTableRow-root:hover': { bgcolor: 'action.hover' },
                      }}>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={HEAD_CELL}>Créneau</TableCell>
                          {week.days.map((d) => (
                            <TableCell key={d.date} align="center" sx={HEAD_CELL}>
                              {d.day.slice(0, 3)} {dayNumber(d.date)}
                              {d.off && (
                                <Typography variant="caption" display="block" color="warning.main" sx={{ textTransform: 'none', fontWeight: 500 }}>
                                  {d.off}
                                </Typography>
                              )}
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {load.slots.map((s) => (
                          <TableRow key={`${s.start}-${s.end}`}>
                            <TableCell sx={{ py: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums' }}>
                                {s.start}–{s.end}
                              </Typography>
                            </TableCell>
                            {s.counts.map((n, i) => (
                              <TableCell key={i} sx={{ px: 0.75, py: 1 }}>
                                {n ? (
                                  <Box sx={loadCard(n, peak)} title={n > 2 ? s.students[i].join('\n') : undefined}>
                                    <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1 }}>
                                    <Box sx={{ flexShrink: 0, minWidth: 0 }}>
                                    <Stack direction="row" alignItems="center" flexWrap="wrap" columnGap={0.5} sx={{ lineHeight: 1.3 }}>
                                      <Typography variant="caption" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                                        {n}
                                      </Typography>
                                      {/* One icon per session: a room for on site, a camera for remote */}
                                      {Array.from({ length: n }, (_, k) =>
                                        k < n - s.remote[i] ? (
                                          <MeetingRoomOutlinedIcon key={k} sx={{ fontSize: 14, color: 'text.secondary' }} titleAccess="Sur site" />
                                        ) : (
                                          <VideocamOutlinedIcon key={k} sx={{ fontSize: 14, color: 'text.secondary' }} titleAccess="À distance" />
                                        )
                                      )}
                                    </Stack>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
                                      séance{n > 1 ? 's' : ''}
                                      {load.hasStatus && s.status[i].held + s.status[i].absent + s.status[i].missing > 0 &&
                                        ` · ${s.status[i].held} tenue${s.status[i].held > 1 ? 's' : ''}`}
                                    </Typography>
                                    </Box>
                                    {/* Names on the right, only when they fit: one or two sessions in the slot */}
                                    {n <= 2 && (
                                      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
                                        {s.students[i].map((name, k) => (
                                          <Typography key={k} variant="caption" noWrap display="block" sx={{ lineHeight: 1.3 }} title={name}>
                                            {name}
                                          </Typography>
                                        ))}
                                      </Box>
                                    )}
                                    </Box>
                                    {load.hasStatus && <StatusBar status={s.status[i]} />}
                                  </Box>
                                ) : (
                                  <Typography variant="body2" color="text.disabled">–</Typography>
                                )}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                        <TableRow sx={{ bgcolor: 'action.hover' }}>
                          <TableCell sx={{ fontWeight: 700, borderTop: (t) => `2px solid ${t.palette.divider}` }}>Total</TableCell>
                          {load.totals.map((n, i) => (
                            <TableCell key={i} align="center" sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums', borderTop: (t) => `2px solid ${t.palette.divider}` }}>
                              {n}
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableBody>
                    </Table>
                  </Box>
                )}
              </Paper>
            );
          })()}
          {view === 'salles' && (() => {
            const lines = roomGrid(week);
            const unassigned = unassignedCounts(week);
            return (
              <Paper variant="outlined" sx={{ mt: 2, p: 2 }}>
                <Stack direction="row" alignItems="baseline" justifyContent="space-between" flexWrap="wrap" gap={1} sx={{ mb: 1.5 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                    Charge par salle
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Séances réservées par salle et par jour
                  </Typography>
                </Stack>
                <RoomLegend />
                {lines.length === 0 && unassigned.every((n) => n === 0) ? (
                  <Typography variant="body2" color="text.secondary">
                    Aucune séance cette semaine.
                  </Typography>
                ) : (
                  <Box sx={{ overflowX: 'auto' }}>
                    <Table
                      size="small"
                      sx={{
                        tableLayout: 'fixed',
                        minWidth: 880,
                        '& .MuiTableCell-root': { borderColor: 'divider', verticalAlign: 'top' },
                        '& .MuiTableBody-root .MuiTableRow-root:hover': { bgcolor: 'action.hover' },
                      }}>
                      <TableHead>
                        <TableRow>
                          <TableCell sx={{ ...HEAD_CELL, width: '16%' }}>Salle</TableCell>
                          {week.days.map((d) => (
                            <TableCell key={d.date} sx={{ ...HEAD_CELL, width: '12%' }}>
                              {d.day.slice(0, 3)} {dayNumber(d.date)}
                              {d.off && (
                                <Typography variant="caption" display="block" color="warning.main" sx={{ textTransform: 'none', fontWeight: 500 }}>
                                  {d.off}
                                </Typography>
                              )}
                            </TableCell>
                          ))}
                        </TableRow>
                      </TableHead>
                      <TableBody>
                        {lines.map(({ room, days }) => (
                          <TableRow key={room.id}>
                            <TableCell sx={{ py: 1 }}>
                              <Typography variant="body2" sx={{ fontWeight: 600, lineHeight: 1.3 }}>
                                {room.name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {room.site}
                              </Typography>
                            </TableCell>
                            {days.map((cells, i) => (
                              <TableCell key={i} sx={{ px: 0.75, py: 1 }}>
                                {cells.length === 0 ? (
                                  <Typography variant="body2" color="text.disabled">–</Typography>
                                ) : (
                                  cells.map((g) => (
                                    <Box key={`${g.start}-${g.end}`} sx={(t) => slotCard(t, g)}>
                                      <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>
                                        {g.start}–{g.end}
                                      </Typography>
                                      <Typography variant="caption" sx={{ display: 'block', lineHeight: 1.3, opacity: 0.85 }}>
                                        {g.rows.length} binôme{g.rows.length > 1 ? 's' : ''}
                                      </Typography>
                                    </Box>
                                  ))
                                )}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))}
                        {unassigned.some((n) => n > 0) && (
                          <TableRow sx={{ bgcolor: (t) => alpha(t.palette.warning.main, 0.08) }}>
                            <TableCell sx={{ fontWeight: 600, color: 'warning.main' }}>Sans salle</TableCell>
                            {unassigned.map((n, i) => (
                              <TableCell key={i} sx={{ px: 0.75, color: n ? 'warning.main' : 'text.disabled', fontWeight: n ? 700 : 400 }}>
                                {n || '–'}
                              </TableCell>
                            ))}
                          </TableRow>
                        )}
                      </TableBody>
                    </Table>
                  </Box>
                )}
              </Paper>
            );
          })()}
        </>
      )}
      <RoomsDialog
        open={roomsOpen}
        onClose={() => {
          setRoomsOpen(false);
          // The room choices of the week may have changed
          if (week) refresh();
        }}
      />
    </Box>
  );
};

export default WeekPlanning;
