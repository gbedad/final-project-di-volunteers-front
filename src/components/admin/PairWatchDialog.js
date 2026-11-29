import React, { useEffect, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Link,
  List,
  ListItem,
  ListItemText,
  Stack,
  TextField,
  Typography,
  useMediaQuery,
} from '@mui/material';
import { useTheme } from '@mui/material/styles';
import { isManager } from '../../js/roles';

const BASE_URL = process.env.REACT_APP_BASE_URL;
export const WATCH_LEVELS = {
  agir: { label: 'À agir', color: 'error' },
  vigilance: { label: 'Vigilance', color: 'warning' },
};
const currentRole = () => {
  try {
    return JSON.parse(localStorage.getItem('user'))?.user?.role;
  } catch {
    return null;
  }
};
const inDays = (n) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('sv-SE');
};
const frDate = (d) => (d ? new Date(d).toLocaleDateString('fr-FR') : '');

// Draft opened in the team member's own mailbox: nothing is sent from here
const mailDraft = (item) => {
  if (!item.tutor?.email) return null;
  const subject = `Des nouvelles du tutorat avec ${item.student.first_name}`;
  const body = `Bonjour ${item.tutor.first_name},

Nous prenons des nouvelles des binômes : comment se passent les séances avec ${item.student.first_name} ? Si quelque chose vous gêne (créneau, disponibilités, motivation de l'élève…), dites-le-nous, nous pouvons en parler.

Merci pour votre engagement,
L'équipe MyCogniverse`;
  return `mailto:${item.tutor.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

// "Binômes à surveiller": signals of a pair and what the team did about it
const PairWatchDialog = ({ item, ready, onClose, onDone, onOpenPair }) => {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const manager = isManager(currentRole());
  const [note, setNote] = useState('');
  const [until, setUntil] = useState(inDays(14));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    setNote('');
    setUntil(inDays(14));
    setError(null);
  }, [item]);
  if (!item) return null;
  const level = WATCH_LEVELS[item.level] || WATCH_LEVELS.vigilance;
  const handled = item.state === 'pris_en_charge';
  const mail = mailDraft(item);

  const save = (action) => {
    setSaving(true);
    setError(null);
    axios
      .post(`${BASE_URL}/admin/pair-watch/${item.pair_id}`, { action, note, until: action === 'en_attente' ? until : null })
      .then(() => onDone())
      .catch((err) => setError(err.response?.data?.error || 'Le suivi n’a pas pu être enregistré'))
      .finally(() => setSaving(false));
  };

  return (
    <Dialog open onClose={onClose} fullScreen={phone} fullWidth maxWidth="sm">
      <DialogTitle sx={{ pb: 1 }}>
        {item.label}
        <Stack direction="row" spacing={1} sx={{ mt: 1 }} flexWrap="wrap" useFlexGap>
          <Chip size="small" color={level.color} label={level.label} />
          {handled && <Chip size="small" variant="outlined" label="Pris en charge" />}
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Typography variant="subtitle2">Signaux</Typography>
        <List dense disablePadding>
          {item.signals.map((s) => (
            <ListItem key={s.type} disableGutters sx={{ py: 0.25 }}>
              <ListItemText primary={`• ${s.label}`} />
            </ListItem>
          ))}
        </List>
        <Typography variant="caption" color="text.secondary">
          Visibles par l’équipe seulement : rien n’est envoyé au tuteur.
        </Typography>

        {item.tutor && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2">Tuteur</Typography>
            <Typography variant="body2">
              {item.tutor.first_name} {item.tutor.last_name}
            </Typography>
            {item.tutor.phone && (
              <Link variant="body2" href={`tel:${item.tutor.phone.replace(/\s/g, '')}`} display="block">
                {item.tutor.phone}
              </Link>
            )}
            {item.tutor.email && (
              <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>
                {item.tutor.email}
              </Typography>
            )}
            {mail && (
              <>
                <Button size="small" variant="outlined" href={mail} sx={{ mt: 1 }}>
                  Écrire au tuteur
                </Button>
                <Typography variant="caption" color="text.secondary" display="block">
                  Ouvre un brouillon dans votre messagerie : à relire, rien n’est envoyé sans vous.
                </Typography>
              </>
            )}
          </Box>
        )}

        <Divider sx={{ my: 2 }} />
        <Typography variant="subtitle2">Suivi de l’équipe</Typography>
        {!ready && (
          <Alert severity="info" sx={{ mt: 1 }}>
            Le suivi (pris en charge, en attente) sera disponible après la mise à jour de la base.
          </Alert>
        )}
        {ready && manager && (
          <Stack spacing={1.5} sx={{ mt: 1 }}>
            <TextField
              size="small"
              label="Note (facultative)"
              placeholder="Par exemple : appelé la maman le 2/12"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              multiline
              minRows={2}
              fullWidth
            />
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              {handled ? (
                <Button variant="contained" disabled={saving} onClick={() => save('reouvert')}>
                  Reprendre le suivi
                </Button>
              ) : (
                <Button variant="contained" disabled={saving} onClick={() => save('pris_en_charge')}>
                  Pris en charge
                </Button>
              )}
            </Stack>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
              <TextField
                type="date"
                size="small"
                label="En attente jusqu’au"
                value={until}
                inputProps={{ min: inDays(1) }}
                onChange={(e) => setUntil(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
              <Button variant="outlined" disabled={saving || !until} onClick={() => save('en_attente')}>
                Mettre en attente
              </Button>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              « Pris en charge » : le binôme passe en bas de la liste ; il revient si un nouveau signal apparaît, ou
              après 30 jours. « En attente » : masqué jusqu’à la date choisie.
            </Typography>
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        )}
        {ready && !manager && (
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
            Le suivi est réservé aux administrateurs.
          </Typography>
        )}

        {item.history?.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2">Historique</Typography>
            <List dense disablePadding>
              {item.history.map((h) => (
                <ListItem key={h.id} disableGutters sx={{ py: 0.25, alignItems: 'flex-start' }}>
                  <ListItemText
                    primary={`${frDate(h.at)} · ${h.action_label}${h.until ? ` jusqu’au ${frDate(h.until)}` : ''} · ${h.by}`}
                    secondary={h.note}
                  />
                </ListItem>
              ))}
            </List>
          </Box>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onOpenPair(item)}>Voir le binôme</Button>
        <Button onClick={onClose}>Fermer</Button>
      </DialogActions>
    </Dialog>
  );
};

export default PairWatchDialog;
