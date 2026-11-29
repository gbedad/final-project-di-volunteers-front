import React, { useState } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import EventAvailableIcon from '@mui/icons-material/EventAvailable';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import AddIcon from '@mui/icons-material/Add';

const BASE_URL = process.env.REACT_APP_BASE_URL;
// Same limit as the server (services/extraSessions.js)
const PLAN_DAYS = 21;
const iso = (d) => d.toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
const today = () => iso(new Date());
const plus = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return iso(d);
};
// Monday and Sunday of next week
const nextWeek = () => {
  const d = new Date(`${today()}T12:00:00`);
  const monday = new Date(d);
  monday.setDate(d.getDate() - ((d.getDay() + 6) % 7) + 7);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  return { from: iso(monday), to: iso(sunday) };
};
const frDay = (s) =>
  new Date(`${s}T12:00:00`).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

// Pair without weekly slot: the tutor fixes the next sessions, week by week
const PlanSessions = ({ pair, onChanged }) => {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const upcoming = (pair.extras || []).filter((e) => e.date >= today());
  const week = nextWeek();
  const nothingNextWeek = !upcoming.some((e) => e.date >= week.from && e.date <= week.to);

  const save = async () => {
    setBusy(true);
    try {
      await axios.post(`${BASE_URL}/my/binomes/${pair.id}/seances-fixees`, {
        date,
        start_time: start,
        end_time: end,
      });
      toast.success('Séance fixée', { position: 'bottom-left' });
      setOpen(false);
      setDate('');
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Enregistrement impossible', { position: 'bottom-left' });
    } finally {
      setBusy(false);
    }
  };
  const cancel = async (e) => {
    try {
      await axios.delete(`${BASE_URL}/my/seances-fixees/${e.id}`);
      toast.success('Séance retirée', { position: 'bottom-left' });
      onChanged();
    } catch (err) {
      toast.error(err.response?.data?.error || 'Annulation impossible', { position: 'bottom-left' });
    }
  };

  return (
    <Stack spacing={1}>
      <Typography fontWeight={600}>Prochaines séances</Typography>
      {nothingNextWeek && (
        <Alert severity="warning" sx={{ py: 0 }}>
          Fixez votre/vos séance(s) de la semaine prochaine.
        </Alert>
      )}
      {upcoming.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          Aucune séance fixée.
        </Typography>
      ) : (
        <Stack spacing={0.25}>
          {upcoming.map((e) => (
            <Stack key={e.id} direction="row" spacing={1} alignItems="center">
              <EventAvailableIcon fontSize="small" color="secondary" />
              <Typography variant="body2" sx={{ flex: 1, minWidth: 0 }}>
                {frDay(e.date)}, {e.start_time}–{e.end_time}
              </Typography>
              {e.kind === 'supplementaire' && (
                <IconButton size="small" aria-label="Retirer cette séance" onClick={() => cancel(e)}>
                  <DeleteOutlineIcon fontSize="small" />
                </IconButton>
              )}
            </Stack>
          ))}
        </Stack>
      )}
      <Button
        size="small"
        variant="contained"
        startIcon={<AddIcon />}
        sx={{ alignSelf: 'flex-start' }}
        onClick={() => setOpen(true)}>
        Fixer une séance
      </Button>

      <Dialog open={open} onClose={() => setOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>Fixer une séance avec {pair.student?.first_name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField
              type="date"
              label="Jour"
              value={date}
              inputProps={{ min: today(), max: plus(PLAN_DAYS) }}
              onChange={(e) => setDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <Stack direction="row" spacing={1}>
              <TextField
                type="time"
                label="Début"
                value={start}
                onChange={(e) => setStart(e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
              <TextField
                type="time"
                label="Fin"
                value={end}
                onChange={(e) => setEnd(e.target.value)}
                InputLabelProps={{ shrink: true }}
                fullWidth
              />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Convenez du jour avec l'élève avant de le fixer. Vous pourrez émarger ce jour-là, comme pour un
              créneau habituel.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Annuler</Button>
          <Button variant="contained" disabled={busy || !date || !start || !end || end <= start} onClick={save}>
            Fixer la séance
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
};

export default PlanSessions;
