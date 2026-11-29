import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogContentText,
  DialogTitle,
  Divider,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';

const BASE_URL = process.env.REACT_APP_BASE_URL;
const frDate = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00Z`).toLocaleDateString('fr-FR') : '');
const hoursText = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

// Attestation of volunteering (volunteer's page, managers only): figures
// of a period, attestation established as a PDF, sent to the volunteer
// only when the team decides
const AttestationAdmin = ({ userId }) => {
  const [data, setData] = useState(null);
  const [period, setPeriod] = useState('0');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [toSend, setToSend] = useState(null);
  const [notice, setNotice] = useState(null);

  const load = useCallback(
    (range) => {
      setError(null);
      axios
        .get(`${BASE_URL}/admin/volunteers/${userId}/attestations`, { params: range || {} })
        .then(({ data: d }) => {
          setData(d);
          setFrom((f) => f || d.figures.from);
          setTo((t) => t || d.figures.to);
        })
        .catch((err) => setError(err.response?.data?.error || 'Les attestations n’ont pas pu être chargées'));
    },
    [userId]
  );
  useEffect(() => {
    load();
  }, [load]);

  const choose = (value) => {
    setPeriod(value);
    if (value === 'autre') return;
    const y = data.years[Number(value)];
    setFrom(y.from);
    setTo(y.to);
    load({ from: y.from, to: y.to });
  };
  const openPdf = (a) => {
    // Opened before the request so that the browser does not block it
    const win = window.open('', '_blank');
    axios
      .get(`${BASE_URL}/admin/attestations/${a.id}/pdf`, { responseType: 'blob' })
      .then(({ data: blob }) => {
        const url = URL.createObjectURL(blob);
        if (win) win.location.href = url;
        else window.location.href = url;
      })
      .catch(() => {
        if (win) win.close();
        setError('Le PDF n’a pas pu être ouvert');
      });
  };
  const issue = () => {
    setBusy(true);
    setError(null);
    axios
      .post(`${BASE_URL}/admin/volunteers/${userId}/attestations`, { from, to })
      .then(({ data: d }) => {
        setNotice(`Attestation ${d.attestation.number} établie. Elle n’est pas envoyée au bénévole.`);
        load({ from, to });
        openPdf(d.attestation);
      })
      .catch((err) => setError(err.response?.data?.error || 'L’attestation n’a pas pu être établie'))
      .finally(() => setBusy(false));
  };
  const send = () => {
    const a = toSend;
    setToSend(null);
    setBusy(true);
    setError(null);
    axios
      .post(`${BASE_URL}/admin/attestations/${a.id}/send`)
      .then(({ data: d }) => {
        setNotice(`Attestation ${d.attestation.number} envoyée à ${d.attestation.sent_to}.`);
        load({ from, to });
      })
      .catch((err) => setError(err.response?.data?.error || 'L’attestation n’a pas pu être envoyée'))
      .finally(() => setBusy(false));
  };

  if (!data && !error) return <LinearProgress sx={{ my: 2 }} />;
  const f = data?.figures;
  return (
    <Box sx={{ mt: 1, minWidth: 0 }}>
      {data && (
        <>
          <Stack spacing={1.5}>
            <TextField select size="small" label="Période" value={period} onChange={(e) => choose(e.target.value)}>
              {data.years.map((y, i) => (
                <MenuItem key={y.from} value={String(i)}>
                  {y.label}
                </MenuItem>
              ))}
              <MenuItem value="autre">Autres dates</MenuItem>
            </TextField>
            {period === 'autre' && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField
                  type="date"
                  size="small"
                  label="Du"
                  value={from}
                  onChange={(e) => setFrom(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
                <TextField
                  type="date"
                  size="small"
                  label="Au"
                  value={to}
                  inputProps={{ min: from }}
                  onChange={(e) => setTo(e.target.value)}
                  InputLabelProps={{ shrink: true }}
                />
                <Button size="small" onClick={() => load({ from, to })} disabled={!from || !to || to < from}>
                  Calculer
                </Button>
              </Stack>
            )}
          </Stack>

          <Box sx={{ mt: 1.5 }}>
            {f.total_minutes ? (
              <>
                <Typography variant="h5" component="div" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                  {hoursText(f.total_minutes)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {f.sessions > 0 &&
                    `${plural(f.sessions, 'séance effectuée', 'séances effectuées')} (${plural(f.students, 'élève')}, ${hoursText(
                      f.tutoring_minutes
                    )})`}
                  {f.sessions > 0 && f.outings > 0 && ' · '}
                  {f.outings > 0 &&
                    `${plural(f.outings, 'sortie accompagnée', 'sorties accompagnées')}${
                      f.outing_minutes ? ` (${hoursText(f.outing_minutes)})` : ''
                    }`}
                </Typography>
                <Typography variant="caption" color="text.secondary" display="block">
                  Du {frDate(f.first_date)} au {frDate(f.last_date)}. Seules les séances effectuées comptent.
                  {f.estimated > 0 && ` ${plural(f.estimated, 'séance')} sans durée : comptée(s) avec la durée du créneau.`}
                </Typography>
              </>
            ) : (
              <Typography variant="body2" color="text.secondary">
                Aucune séance effectuée ni sortie accompagnée sur cette période.
              </Typography>
            )}
          </Box>

          {!data.ready && (
            <Alert severity="info" sx={{ mt: 1.5 }}>
              Les attestations seront disponibles après la mise à jour de la base.
            </Alert>
          )}
          {data.ready && (
            <Button
              variant="contained"
              size="small"
              sx={{ mt: 1.5 }}
              disabled={busy || !f.total_minutes}
              onClick={issue}>
              Établir l’attestation (PDF)
            </Button>
          )}
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.5 }}>
            Signée par {data.signatory.name}, {data.signatory.title.toLowerCase()}. Le bénévole ne reçoit rien tant que vous
            n’appuyez pas sur « Envoyer ».
          </Typography>
        </>
      )}
      {notice && (
        <Alert severity="success" sx={{ mt: 1.5 }} onClose={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert severity="error" sx={{ mt: 1.5 }}>
          {error}
        </Alert>
      )}

      {data?.list?.length > 0 && (
        <>
          <Divider sx={{ my: 1.5 }} />
          <Typography variant="subtitle2">Attestations établies</Typography>
          <List dense disablePadding>
            {data.list.map((a) => (
              <ListItem key={a.id} disableGutters sx={{ display: 'block', py: 0.75 }}>
                <ListItemText
                  primary={`${a.number} · ${hoursText(a.total_minutes)}`}
                  secondary={`Du ${frDate(a.first_date || a.from)} au ${frDate(a.last_date || a.to)} · établie le ${frDate(
                    a.created_at
                  )}${a.created_by_name ? ` par ${a.created_by_name}` : ''}${
                    a.sent_at ? ` · envoyée le ${frDate(a.sent_at)} à ${a.sent_to}` : ' · pas envoyée'
                  }`}
                  secondaryTypographyProps={{ sx: { wordBreak: 'break-word' } }}
                />
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mt: 0.5, '& .MuiButton-root': { whiteSpace: 'nowrap' } }}>
                  <Button size="small" variant="outlined" onClick={() => openPdf(a)}>
                    Voir le PDF
                  </Button>
                  <Button size="small" disabled={busy} onClick={() => setToSend(a)}>
                    {a.sent_at ? 'Renvoyer' : 'Envoyer au bénévole'}
                  </Button>
                </Stack>
              </ListItem>
            ))}
          </List>
        </>
      )}

      <Dialog open={!!toSend} onClose={() => setToSend(null)}>
        <DialogTitle>Envoyer l’attestation ?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            L’attestation {toSend?.number} ({toSend && hoursText(toSend.total_minutes)}) sera envoyée en pièce jointe à{' '}
            <b>{data?.figures.user.email || 'l’adresse du bénévole'}</b>.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setToSend(null)}>Annuler</Button>
          <Button variant="contained" onClick={send}>
            Envoyer
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default AttestationAdmin;
