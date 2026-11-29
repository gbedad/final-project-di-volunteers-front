import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  Alert,
  Box,
  Button,
  Chip,
  LinearProgress,
  Stack,
  ToggleButton,
  ToggleButtonGroup,
  Tooltip,
  Typography,
} from '@mui/material';

const BASE_URL = process.env.REACT_APP_BASE_URL;
// Validated together (colour-blind separation, contrast): one colour each
const COLORS = { held: '#2a78d6', absent: '#d95926', cancelled: '#6250d6' };
const SERIES = [
  { key: 'held', label: 'Faites' },
  { key: 'absent', label: 'Élève absent' },
  { key: 'cancelled', label: 'Annulées' },
];
const SHOWN = 25;

const frDate = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const monthLabel = (m, style = 'long') => {
  const s = new Date(`${m}-15T12:00:00Z`).toLocaleDateString('fr-FR', { month: style, year: style === 'long' ? 'numeric' : undefined });
  return s.charAt(0).toUpperCase() + s.slice(1);
};
const hoursText = (minutes) => {
  const h = Math.floor(minutes / 60);
  const m = Math.round(minutes % 60);
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`;
};
const plural = (n, one, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

const Tile = ({ value, label, hint }) => (
  <Box sx={{ minWidth: 0 }}>
    <Typography variant="h5" component="div" sx={{ fontVariantNumeric: 'tabular-nums', lineHeight: 1.2 }}>
      {value}
    </Typography>
    <Typography variant="body2" color="text.secondary">
      {label}
    </Typography>
    {hint && (
      <Typography variant="caption" color="text.secondary" display="block">
        {hint}
      </Typography>
    )}
  </Box>
);

// Sessions per month: stacked bars (held, absent, cancelled)
const MonthBars = ({ months }) => {
  const max = Math.max(1, ...months.map((m) => m.held + m.absent + m.cancelled));
  const H = 96;
  return (
    <Box>
      <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
        {SERIES.map((s) => (
          <Stack key={s.key} direction="row" spacing={0.5} alignItems="center">
            <Box sx={{ width: 10, height: 10, borderRadius: '2px', bgcolor: COLORS[s.key] }} />
            <Typography variant="caption" color="text.secondary">
              {s.label}
            </Typography>
          </Stack>
        ))}
      </Stack>
      <Box
        role="img"
        aria-label={months
          .map((m) => `${monthLabel(m.month)} : ${m.held} faites, ${m.absent} absences, ${m.cancelled} annulées`)
          .join(' ; ')}
        sx={{ display: 'flex', alignItems: 'flex-end', gap: 1, height: H + 20, borderBottom: 1, borderColor: 'divider', pb: '20px', position: 'relative' }}>
        {months.map((m) => {
          const total = m.held + m.absent + m.cancelled;
          return (
            <Tooltip
              key={m.month}
              arrow
              title={
                <Box>
                  <b>{monthLabel(m.month)}</b>
                  <br />
                  {m.held} faite(s) · {m.absent} absence(s) · {m.cancelled} annulée(s)
                </Box>
              }>
              <Box sx={{ flex: 1, maxWidth: 40, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', position: 'relative', cursor: 'default' }}>
                <Box sx={{ display: 'flex', flexDirection: 'column-reverse', gap: '2px' }}>
                  {SERIES.map((s) =>
                    m[s.key] ? (
                      <Box
                        key={s.key}
                        sx={{
                          height: `${(m[s.key] / max) * H}px`,
                          bgcolor: COLORS[s.key],
                          borderRadius: 0,
                          '&:last-of-type': { borderRadius: '4px 4px 0 0' },
                        }}
                      />
                    ) : null
                  )}
                </Box>
                {total > 0 && (
                  <Typography variant="caption" sx={{ position: 'absolute', bottom: `${(total / max) * H + 2 * (SERIES.filter((x) => m[x.key]).length - 1) + 3}px`, width: '100%', textAlign: 'center', color: 'text.secondary', lineHeight: 1 }}>
                    {total}
                  </Typography>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ position: 'absolute', bottom: -20, width: '100%', textAlign: 'center', lineHeight: '18px' }}>
                  {monthLabel(m.month, 'short').replace('.', '')}
                </Typography>
              </Box>
            </Tooltip>
          );
        })}
      </Box>
    </Box>
  );
};

// The tutor's mark (1 to 5) over time
const Marks = ({ points }) => {
  if (!points.length) return null;
  const W = 280;
  const H = 70;
  const L = 18;
  const x = (i) => (points.length === 1 ? (W + L) / 2 : L + 8 + (i * (W - L - 16)) / (points.length - 1));
  const y = (v) => H - 8 - ((v - 1) * (H - 16)) / 4;
  return (
    <Box sx={{ mt: 2 }}>
      <Typography variant="subtitle2">Note de progression donnée par le tuteur (1 à 5)</Typography>
      <Box component="svg" viewBox={`0 0 ${W} ${H}`} sx={{ width: '100%', maxWidth: 420, height: 'auto', display: 'block' }} role="img"
        aria-label={points.map((p) => `${frDate(p.date)} : ${p.value} sur 5`).join(' ; ')}>
        {[1, 3, 5].map((v) => (
          <g key={v}>
            <line x1={L} x2={W} y1={y(v)} y2={y(v)} stroke="#e0e0e0" strokeWidth={1} />
            <text x={L - 6} y={y(v) + 3.5} textAnchor="end" fontSize="10" fill="#757575">
              {v}
            </text>
          </g>
        ))}
        {points.length > 1 && (
          <polyline fill="none" stroke={COLORS.held} strokeWidth={2} points={points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ')} />
        )}
        {points.map((p, i) => (
          <circle key={`${p.date}-${i}`} cx={x(i)} cy={y(p.value)} r={4.5} fill={COLORS.held} stroke="#fff" strokeWidth={2}>
            <title>{`${frDate(p.date)} : ${p.value}/5`}</title>
          </circle>
        ))}
      </Box>
      <Typography variant="caption" color="text.secondary">
        {points.length === 1
          ? `Une seule note : ${points[0].value}/5 le ${frDate(points[0].date)}.`
          : `${points.length} notes, de ${frDate(points[0].date)} (${points[0].value}/5) à ${frDate(points[points.length - 1].date)} (${points[points.length - 1].value}/5).`}
      </Typography>
    </Box>
  );
};

// One event of the timeline: colour of the dot, title, details
const describe = (e) => {
  if (e.kind === 'pair_start')
    return { color: '#00695c', title: `Début du binôme avec ${e.tutor || 'un tuteur'}`, detail: e.subjects?.join(', ') };
  if (e.kind === 'pair_end')
    return { color: '#616161', title: `Fin du binôme avec ${e.tutor || 'le tuteur'}`, detail: e.reason };
  if (e.kind === 'break')
    return {
      color: '#9e9e9e',
      title: `Pas de séance${e.to && e.to !== e.date ? ` jusqu’au ${frDate(e.to)}` : ''}`,
      detail: [e.reason, e.note].filter(Boolean).join(' · '),
      chip: e.upcoming ? 'à venir' : null,
    };
  if (e.kind === 'incident')
    return { color: '#c62828', title: `Incident : ${e.type}`, detail: e.note, chip: e.resolved ? null : 'à traiter' };
  // Session
  if (e.attendance === 'absent') return { color: COLORS.absent, title: 'Élève absent', detail: e.tutor };
  if (e.attendance === 'annulé')
    return {
      color: COLORS.cancelled,
      title: `Séance annulée${e.cancelled_by === 'eleve' ? ' par l’élève' : e.cancelled_by === 'tuteur' ? ' par le tuteur' : ''}`,
      detail: e.tutor,
    };
  return {
    color: COLORS.held,
    title: `Séance faite${e.duration ? ` · ${hoursText(e.duration)}` : ''}${e.late ? ' · retard' : ''}`,
    detail: [e.tutor, e.via && `émargée ${e.via === 'application' ? 'dans l’application' : e.via === 'équipe' ? 'par l’équipe' : `sur ${e.via}`}`]
      .filter(Boolean)
      .join(' · '),
    report: e.work || e.remark || e.progress ? e : null,
  };
};

// "Progression" of the student's page (team only)
const StudentProgress = ({ studentId }) => {
  const [data, setData] = useState(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState('all');
  const [all, setAll] = useState(false);
  useEffect(() => {
    setData(null);
    axios
      .get(`${BASE_URL}/admin/students/${studentId}/progress`)
      .then(({ data: d }) => setData(d))
      .catch(() => setError(true));
  }, [studentId]);

  const events = useMemo(() => {
    if (!data) return [];
    if (filter === 'reports') return data.events.filter((e) => e.kind === 'session' && (e.work || e.remark || e.progress));
    if (filter === 'issues')
      return data.events.filter((e) => e.kind === 'incident' || e.late || (e.kind === 'session' && e.attendance !== 'présent'));
    return data.events;
  }, [data, filter]);

  if (error) return <Alert severity="error">La progression n’a pas pu être chargée.</Alert>;
  if (!data) return <LinearProgress />;
  const f = data.figures;
  if (!data.events.length)
    return (
      <Typography variant="body2" color="text.secondary">
        Rien d’enregistré pour l’instant : la progression apparaîtra avec le premier binôme et les premières séances.
      </Typography>
    );

  const shown = all ? events : events.slice(0, SHOWN);
  let month = null;
  return (
    <Box>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: 'repeat(2, 1fr)', sm: 'repeat(3, 1fr)', md: 'repeat(6, 1fr)' }, mb: 2 }}>
        <Tile value={f.held} label={f.held > 1 ? 'séances faites' : 'séance faite'} hint={hoursText(f.minutes)} />
        <Tile value={f.attendance_rate === null ? '—' : `${f.attendance_rate} %`} label="assiduité" hint="faites / (faites + absences)" />
        <Tile value={f.absent} label={f.absent > 1 ? 'absences' : 'absence'} />
        <Tile
          value={f.cancelled}
          label={f.cancelled > 1 ? 'annulations' : 'annulation'}
          hint={f.cancelled ? `élève : ${f.cancelled_by_student} · tuteur : ${f.cancelled_by_tutor}` : null}
        />
        <Tile value={f.late} label={f.late > 1 ? 'retards' : 'retard'} />
        <Tile value={f.reports} label={f.reports > 1 ? 'comptes-rendus' : 'compte-rendu'} hint={f.held ? `sur ${plural(f.held, 'séance')}` : null} />
      </Box>

      {data.months.length > 0 && <MonthBars months={data.months} />}
      <Marks points={data.progress} />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} justifyContent="space-between" sx={{ mt: 3, mb: 1 }}>
        <Typography variant="subtitle2">Historique</Typography>
        <ToggleButtonGroup size="small" exclusive value={filter} onChange={(_, v) => v && setFilter(v)}>
          <ToggleButton value="all">Tout</ToggleButton>
          <ToggleButton value="reports">Comptes-rendus</ToggleButton>
          <ToggleButton value="issues">Difficultés</ToggleButton>
        </ToggleButtonGroup>
      </Stack>
      {!events.length && (
        <Typography variant="body2" color="text.secondary">
          {filter === 'reports' ? 'Aucun compte-rendu écrit pour l’instant.' : 'Aucune absence, annulation, retard ni incident.'}
        </Typography>
      )}
      <Box component="ol" sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {shown.map((e) => {
          const d = describe(e);
          const m = e.date.slice(0, 7);
          const heading = m !== month;
          month = m;
          return (
            <React.Fragment key={e.id}>
              {heading && (
                <Box component="li" sx={{ mt: 1.5, mb: 0.5 }}>
                  <Typography variant="overline" color="text.secondary">
                    {monthLabel(m)}
                  </Typography>
                </Box>
              )}
              <Box component="li" sx={{ display: 'flex', gap: 1.5, py: 0.75, borderLeft: 2, borderColor: 'divider', ml: '5px', pl: 2, position: 'relative' }}>
                <Box sx={{ position: 'absolute', left: -7, top: 12, width: 12, height: 12, borderRadius: '50%', bgcolor: d.color, border: '2px solid', borderColor: 'background.paper' }} />
                <Typography variant="body2" color="text.secondary" sx={{ width: 52, flexShrink: 0, pt: '1px', fontVariantNumeric: 'tabular-nums' }}>
                  {frDate(e.date)}
                </Typography>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 500 }}>
                    {d.title}
                    {d.chip && <Chip size="small" label={d.chip} sx={{ ml: 1, height: 20 }} />}
                  </Typography>
                  {d.detail && (
                    <Typography variant="caption" color="text.secondary" display="block">
                      {d.detail}
                    </Typography>
                  )}
                  {d.report && (
                    <Box sx={{ mt: 0.5, p: 1, bgcolor: 'action.hover', borderRadius: 1 }}>
                      {d.report.work && (
                        <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          {d.report.work}
                        </Typography>
                      )}
                      {d.report.remark && (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                          Remarque : {d.report.remark}
                        </Typography>
                      )}
                      {d.report.progress && (
                        <Typography variant="caption" color="text.secondary">
                          Note de progression : {d.report.progress}/5
                        </Typography>
                      )}
                    </Box>
                  )}
                </Box>
              </Box>
            </React.Fragment>
          );
        })}
      </Box>
      {events.length > SHOWN && (
        <Button size="small" sx={{ mt: 1 }} onClick={() => setAll(!all)}>
          {all ? 'Voir moins' : `Voir tout (${events.length})`}
        </Button>
      )}
    </Box>
  );
};

export default StudentProgress;
