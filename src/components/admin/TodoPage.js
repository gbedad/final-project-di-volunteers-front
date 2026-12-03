import React, { useCallback, useEffect, useState } from 'react';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  Container,
  LinearProgress,
  List,
  ListItemButton,
  ListItemText,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import PageHeader from './PageHeader';
import PairWatchDialog, { WATCH_LEVELS } from './PairWatchDialog';

const BASE_URL = process.env.REACT_APP_BASE_URL;
// Colour of the count by urgency
const COLORS = {
  error: 'error.main',
  warning: 'warning.dark',
  info: 'primary.main',
};

// The two pages fed by /admin/todo: each block says its page
const PAGES = {
  'a-traiter': { title: 'À traiter', path: '/a-traiter' },
  administratif: { title: 'Administratif', path: '/administratif' },
};

// "À traiter" and "Administratif": what waits for the team, each with where
// to act. Also used by "Contrôles" (inconsistencies in the data), with its
// own endpoint and no page.
const TodoPage = ({
  endpoint = '/admin/todo',
  page = null,
  title = 'À traiter',
  subtitle = "Ce qui attend une action de l'équipe. Appuyez sur une ligne pour y aller.",
  emptyText = 'Rien à traiter pour le moment.',
  doneLabel = 'À jour :',
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const [blocks, setBlocks] = useState(null);
  const [error, setError] = useState(false);
  // "Binômes à surveiller": the pair opened in the dialog
  const [watched, setWatched] = useState(null);
  const userLogged =
    location.state?.userLogged ||
    (() => {
      try {
        return JSON.parse(localStorage.getItem('user'));
      } catch {
        return null;
      }
    })();

  const load = useCallback(() => {
    setError(false);
    axios
      .get(`${BASE_URL}${endpoint}`)
      .then(({ data }) => setBlocks(data))
      .catch(() => setError(true));
  }, [endpoint]);
  useEffect(() => {
    setBlocks(null);
    load();
  }, [load]);

  const go = (link) => {
    if (!link) return;
    if (link.userId) {
      navigate('/change-status', {
        state: { userId: link.userId, userLogged },
      });
    } else {
      navigate(link.path, {
        state: { userLogged, open: link.open, pairId: link.pairId },
      });
    }
  };

  const mine = (blocks || []).filter((b) => !page || !b.page || b.page === page);
  const todo = mine.filter((b) => b.count > 0);
  const done = mine.filter((b) => b.count === 0);
  // The other page, so nothing waits unseen there
  const otherKey = page && Object.keys(PAGES).find((k) => k !== page);
  const otherCount = otherKey
    ? (blocks || []).filter((b) => b.page === otherKey).reduce((n, b) => n + b.count, 0)
    : 0;
  return (
    <Container maxWidth="lg" sx={{ mt: 4, mb: 4 }}>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <Button size="small" onClick={load}>
            Actualiser
          </Button>
        }
      />
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          La liste n'a pas pu être chargée. Réessayez avec « Actualiser ».
        </Alert>
      )}
      {!blocks && !error && <LinearProgress />}
      {blocks && todo.length === 0 && (
        <Alert severity="success" sx={{ mb: 2 }}>
          {emptyText}
        </Alert>
      )}
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          alignItems: 'start',
        }}>
        {todo.map((b) => (
          <Paper key={b.key} variant="outlined" sx={{ p: 2, minWidth: 0 }}>
            <Stack direction="row" spacing={1.5} alignItems="baseline">
              <Typography
                variant="h4"
                component="span"
                sx={{
                  color: COLORS[b.severity],
                  fontVariantNumeric: 'tabular-nums',
                }}>
                {b.count}
              </Typography>
              <Typography variant="h6" component="h2" sx={{ lineHeight: 1.2 }}>
                {b.label}
              </Typography>
            </Stack>
            {b.hint && (
              <Typography
                variant="body2"
                color="text.secondary"
                sx={{ mt: 0.5 }}>
                {b.hint}
              </Typography>
            )}
            <List dense disablePadding sx={{ mt: 1 }}>
              {b.items.map((i) => (
                <ListItemButton
                  key={i.id}
                  onClick={() => (b.key === 'watch' ? setWatched(i) : go(i.link || b.link))}
                  sx={{
                    borderRadius: 1,
                    px: 1,
                    ...(i.state === 'pris_en_charge' && { opacity: 0.6 }),
                  }}>
                  {i.level && (
                    <Box
                      component="span"
                      aria-label={WATCH_LEVELS[i.level]?.label}
                      title={WATCH_LEVELS[i.level]?.label}
                      sx={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        flexShrink: 0,
                        mr: 1.25,
                        bgcolor: i.state === 'pris_en_charge' ? 'grey.400' : `${WATCH_LEVELS[i.level]?.color}.main`,
                      }}
                    />
                  )}
                  <ListItemText
                    primary={i.state === 'pris_en_charge' ? `${i.label} · pris en charge` : i.label}
                    secondary={i.detail}
                    primaryTypographyProps={{ noWrap: true }}
                  />
                </ListItemButton>
              ))}
            </List>
            {b.link && (
              <Button size="small" sx={{ mt: 0.5 }} onClick={() => go(b.link)}>
                {b.count > b.items.length ? `Voir les ${b.count}` : 'Y aller'}
              </Button>
            )}
            {b.key === 'watch' && b.waiting > 0 && (
              <Typography variant="caption" color="text.secondary" display="block">
                {b.waiting} binôme(s) en attente, masqué(s) jusqu’à la date choisie.
              </Typography>
            )}
            {!b.link && b.count > b.items.length && (
              <Typography variant="caption" color="text.secondary">
                et {b.count - b.items.length} autre(s)
              </Typography>
            )}
          </Paper>
        ))}
      </Box>
      {done.length > 0 && (
        <Stack
          direction="row"
          spacing={1}
          alignItems="center"
          flexWrap="wrap"
          useFlexGap
          sx={{ mt: 3 }}>
          <Typography variant="body2" color="text.secondary">
            {doneLabel}
          </Typography>
          {done.map((b) => (
            <Chip
              key={b.key}
              size="small"
              variant="outlined"
              color="success"
              icon={<CheckCircleIcon />}
              label={b.label}
            />
          ))}
        </Stack>
      )}
      {blocks && otherKey && (
        <Typography variant="body2" color="text.secondary" sx={{ mt: 3 }}>
          {PAGES[otherKey].title} :{' '}
          {otherCount > 0 ? `${otherCount} en attente` : 'rien en attente'}.{' '}
          <Button
            size="small"
            sx={{ verticalAlign: 'baseline', p: 0, minWidth: 0 }}
            onClick={() => navigate(PAGES[otherKey].path, { state: { userLogged } })}>
            Voir la page
          </Button>
        </Typography>
      )}
      {watched && (
        <PairWatchDialog
          item={watched}
          ready={(blocks || []).find((b) => b.key === 'watch')?.ready}
          onClose={() => setWatched(null)}
          onDone={() => {
            setWatched(null);
            load();
          }}
          onOpenPair={(i) => go(i.link)}
        />
      )}
    </Container>
  );
};

export default TodoPage;
