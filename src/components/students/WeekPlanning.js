import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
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
import { green } from '@mui/material/colors';
import useSessionState from '../../js/useSessionState';
import ChevronLeftIcon from '@mui/icons-material/ChevronLeft';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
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
      if (!slots.has(key)) slots.set(key, { start: r.start, end: r.end, counts: Array(7).fill(0) });
      slots.get(key).counts[i] += 1;
    })
  );
  const list = [...slots.values()].sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
  const totals = week.days.map((_, i) => list.reduce((n, s) => n + s.counts[i], 0));
  return { slots: list, totals, total: totals.reduce((n, x) => n + x, 0) };
};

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

// Slot of the room view: a small card edged by its state (red full, orange at the alert threshold)
const slotCard = (t, g) => {
  const c = g.conflict ? t.palette.error.main : g.warning ? t.palette.warning.main : t.palette.primary.main;
  return { mb: 0.5, px: 1, py: 0.5, borderRadius: 1, borderLeft: `3px solid ${c}`, bgcolor: alpha(c, 0.08) };
};

// Sheet of one session, opened by a tap: its room in one tap (the suggested
// one first when there is one), or no room. With a slot of several sessions,
// the box applies the room to the whole slot.
const RoomSheet = ({ sheet, rooms, onChoose, onClose }) => {
  const { row, group } = sheet;
  const [wholeSlot, setWholeSlot] = useState(false);
  const count = group.filter((r) => !r.remote && r.kind !== 'pause').length;
  const targets = wholeSlot ? group : [row];
  const sites = [...new Set(rooms.map((x) => x.site))];
  return (
    <>
      <DialogTitle sx={{ pb: 0.5 }}>
        {row.student}
        <Typography variant="body2" color="text.secondary">
          {row.start}–{row.end} · {dateLabel(row.date)}
        </Typography>
      </DialogTitle>
      <DialogContent>
        {row.suggested_room_id && (
          <Button fullWidth variant="contained" color="info" sx={{ mb: 2 }} onClick={() => onChoose(targets, String(row.suggested_room_id))}>
            Accepter la proposition : {row.suggested_room_label}
          </Button>
        )}
        {sites.map((site) => (
          <Box key={site} sx={{ mb: 1.5 }}>
            <Typography variant="caption" color="text.secondary">
              {site}
            </Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 0.5 }}>
              {rooms
                .filter((x) => x.site === site)
                .map((x) => (
                  <Button
                    key={x.id}
                    variant={x.id === row.room_id ? 'contained' : 'outlined'}
                    sx={x.id === row.room_id ? {} : TOGGLE}
                    onClick={() => onChoose(targets, String(x.id))}>
                    {x.name}
                  </Button>
                ))}
            </Stack>
          </Box>
        ))}
        <Button color="inherit" onClick={() => onChoose(targets, '')} sx={{ mt: 0.5 }}>
          Aucune salle
        </Button>
        {count > 1 && (
          <FormControlLabel
            sx={{ display: 'flex', mt: 1.5 }}
            control={<Checkbox checked={wholeSlot} onChange={(e) => setWholeSlot(e.target.checked)} />}
            label={`Appliquer à tout le créneau (${count} séances)`}
          />
        )}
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
  // Room painted on the sessions of the détail view: a room id, 'clear', or null
  const [brush, setBrush] = useState(null);
  // Session opened by a tap: { row, group } (group = the slot it belongs to)
  const [sheet, setSheet] = useState(null);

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
  const saveRooms = (rows, value) =>
    Promise.all(
      rows.map((r) =>
        axios.put(`${BASE_URL}/admin/session-rooms`, {
          binome_id: r.binome_id,
          date: r.date,
          start_time: r.start,
          room_id: value === '' ? null : Number(value),
        })
      )
    )
      .then(refresh)
      .catch((err) => toast.error(err.response?.data?.error || 'La salle n’a pas pu être enregistrée'));

  // Paints the brush's room on these sessions (pauses and remote ones are left out)
  const paint = (rows) => {
    if (!brush) return toast('Choisissez une salle dans le pinceau, ou touchez une séance');
    const targets = rows.filter((r) => !r.remote && r.kind !== 'pause');
    if (targets.length) saveRooms(targets, brush === 'clear' ? '' : String(brush));
  };

  // Room chosen in the sheet, for the session (or its whole slot)
  const choose = (rows, value) => {
    setSheet(null);
    const targets = rows.filter((r) => !r.remote && r.kind !== 'pause');
    if (targets.length) saveRooms(targets, value);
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
          {view === 'detail' && (
            // Stays under the top bar (fixed, about 60 to 72 px) while the sessions scroll
            <Paper
              variant="outlined"
              className="no-print"
              sx={{ mb: 2, p: 1.5, position: 'sticky', top: { xs: 60, sm: 72 }, zIndex: 5, bgcolor: 'background.paper', boxShadow: 1 }}>
              <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.5}>
                <Typography variant="body2" sx={{ fontWeight: 600 }}>
                  Pinceau
                </Typography>
                {[...new Set((week.rooms || []).map((x) => x.site))].map((site) => (
                  <Stack key={site} direction="row" alignItems="center" gap={0.5}>
                    <Typography variant="caption" color="text.secondary">
                      {site}
                    </Typography>
                    <ToggleButtonGroup size="small" exclusive value={brush} onChange={(e, v) => setBrush(v)} aria-label={`Salles ${site}`}>
                      {week.rooms
                        .filter((x) => x.site === site)
                        .map((x) => (
                          <ToggleButton key={x.id} value={x.id} sx={TOGGLE}>
                            {x.name}
                          </ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                  </Stack>
                ))}
                <ToggleButtonGroup size="small" exclusive value={brush} onChange={(e, v) => setBrush(v)} aria-label="Effacer la salle">
                  <ToggleButton value="clear" sx={TOGGLE}>
                    Effacer
                  </ToggleButton>
                </ToggleButtonGroup>
              </Stack>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                {brush
                  ? 'Touchez une séance ou un créneau (en-tête gris) pour y mettre la salle. Touchez le pinceau à nouveau pour le lâcher.'
                  : 'Touchez une séance pour choisir sa salle. Pour une salle sur plusieurs séances, choisissez-la dans le pinceau.'}
              </Typography>
            </Paper>
          )}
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
                      {slotGroups(d.rows).map((g) => {
                        const shared = g.rows.length > 1;
                        return (
                          <React.Fragment key={`${d.date}-${g.key}`}>
                            {shared && (
                              <TableRow>
                                <TableCell
                                  colSpan={7}
                                  onClick={() => paint(g.rows)}
                                  sx={{
                                    bgcolor: 'action.hover',
                                    color: 'primary.main',
                                    fontWeight: 600,
                                    fontSize: '0.78rem',
                                    py: '2px !important',
                                    borderBottom: 0,
                                    cursor: brush ? 'pointer' : 'default',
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
                                      onClick={() => (brush ? paint([r]) : setSheet({ row: r, group: g.rows }))}
                                      color={r.room_conflict ? 'error' : r.room_warning ? 'warning' : r.suggested_room_label ? 'info' : r.needs_room ? 'warning' : 'primary'}
                                      variant={r.room_id ? 'filled' : 'outlined'}
                                      label={
                                        r.room_label ||
                                        (r.suggested_room_label ? `Proposée : ${r.suggested_room_label}` : r.needs_room ? 'À définir' : 'Aucune')
                                      }
                                      aria-label={`Salle de ${r.student} le ${r.date}`}
                                      sx={{ maxWidth: '100%', fontSize: '0.8rem', cursor: 'pointer' }}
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
          <Dialog open={!!sheet} onClose={() => setSheet(null)} fullWidth maxWidth="xs">
            {sheet && <RoomSheet sheet={sheet} rooms={week.rooms || []} onChoose={choose} onClose={() => setSheet(null)} />}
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
                    Séances par créneau et par jour · pauses non comptées · sans détail des binômes
                  </Typography>
                </Stack>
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
                                  <Box sx={loadCard(n, peak)}>
                                    <Typography variant="caption" sx={{ display: 'block', fontWeight: 700, lineHeight: 1.3, fontVariantNumeric: 'tabular-nums' }}>
                                      {n}
                                    </Typography>
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
                                      séance{n > 1 ? 's' : ''}
                                    </Typography>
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
                    Séances réservées par salle et par jour · orange : seuil d’alerte · rouge : salle pleine
                  </Typography>
                </Stack>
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
                                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', lineHeight: 1.3 }}>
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
