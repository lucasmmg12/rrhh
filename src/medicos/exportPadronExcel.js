import ExcelJS from 'exceljs';

function formatDateAR(isoStr) {
  if (!isoStr) return '—';
  const clean = String(isoStr).split('T')[0];
  if (clean.startsWith('1900')) return '—';
  const parts = clean.split('-');
  if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
  return isoStr;
}

function calcEdad(isoStr) {
  if (!isoStr) return '—';
  const clean = String(isoStr).split('T')[0];
  if (clean.startsWith('1900')) return '—';
  const nac = new Date(clean + 'T00:00:00');
  if (isNaN(nac.getTime())) return '—';
  const today = new Date();
  let edad = today.getFullYear() - nac.getFullYear();
  const m = today.getMonth() - nac.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < nac.getDate())) edad--;
  return edad >= 18 && edad <= 105 ? `${edad} años` : '—';
}

function formatAntiguedad(primeraIso, ultimaIso) {
  if (!primeraIso || !ultimaIso) return '—';
  const d1 = new Date(primeraIso + 'T00:00:00');
  const d2 = new Date(ultimaIso + 'T00:00:00');
  if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return '—';
  const diffDays = Math.max(1, Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24)));
  const years = Math.floor(diffDays / 365);
  const months = Math.floor((diffDays % 365) / 30);
  if (years > 0 && months > 0) return `${years}a ${months}m`;
  if (years > 0) return `${years} ${years === 1 ? 'año' : 'años'}`;
  if (months > 0) return `${months} ${months === 1 ? 'mes' : 'meses'}`;
  return `${diffDays}d`;
}

function cleanNameForFile(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
}

function summarizeActividades(act) {
  if (!act) return '';
  const list = [];
  if (act.consultorio_externo > 0) list.push('Consultorio');
  if (act.guardia > 0) list.push('Guardia');
  if (act.internacion > 0) list.push('Internación');
  if (act.quirofano > 0) list.push('Quirófano');
  if (act.interconsultas > 0) list.push('Interconsultas');
  if (act.practicas_medicas > 0) list.push('Prácticas');
  return list.join(' • ');
}

export async function exportPadronToStyledExcel(doctors, activeFiltersMeta = []) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Sanatorio Argentino — Innovación y Transformación Digital';
  wb.created = new Date();

  const ws = wb.addWorksheet('Padrón Médicos', {
    views: [{ state: 'frozen', ySplit: 9, showGridLines: true }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });

  // Definición de columnas
  const columns = [
    { key: 'idx', header: '#', width: 6 },
    { key: 'nombre', header: 'Médico / Prestador', width: 32 },
    { key: 'matricula', header: 'Matrícula MP', width: 14 },
    { key: 'especialidad', header: '1ª Especialidad', width: 24 },
    { key: 'secundarias', header: 'Especialidades Secundarias', width: 28 },
    { key: 'profesion', header: 'Profesión / Grupo', width: 20 },
    { key: 'estado', header: 'Estado Actual', width: 16 },
    { key: 'modalidad', header: 'Modalidad', width: 22 },
    { key: 'guardia_conv', header: 'Guardia Convenios', width: 26 },
    { key: 'cargo', header: 'Cargo / Jefatura', width: 18 },
    { key: 'sedes', header: 'Sedes de Atención', width: 28 },
    { key: 'cuil', header: 'CUIL / CUIT', width: 17 },
    { key: 'dni', header: 'DNI', width: 13 },
    { key: 'fecha_nacimiento', header: 'Fecha de Nacimiento', width: 18 },
    { key: 'edad', header: 'Edad', width: 11 },
    { key: 'razon_social', header: 'Razón Social', width: 28 },
    { key: 'direccion', header: 'Dirección', width: 34 },
    { key: 'seguro', header: 'Seguro RC', width: 22 },
    { key: 'seguro_vto', header: 'Vto. Seguro', width: 14 },
    { key: 'nro_sss', header: 'N° SSS', width: 13 },
    { key: 'primera', header: '1ª Atención', width: 14 },
    { key: 'ultima', header: 'Últ. Atención', width: 14 },
    { key: 'trayectoria', header: 'Trayectoria', width: 14 },
    { key: 'atenciones', header: 'Total Atenciones', width: 16 },
    { key: 'actividades', header: 'Actividades Asistenciales', width: 30 },
    { key: 'liquida', header: 'Liquida SALUS', width: 15 },
    { key: 'alquila', header: 'Alquila Consultorio', width: 18 },
    { key: 'telefono', header: 'Teléfono', width: 18 },
    { key: 'email', header: 'Email', width: 28 },
  ];

  ws.columns = columns.map(c => ({ key: c.key, width: c.width }));
  const lastColLetter = ws.getColumn(columns.length).letter;

  // ── 1. LOGO INSTITUCIONAL SANATORIO ARGENTINO ──
  try {
    const resp = await fetch('/logosanatorio.png');
    if (resp.ok) {
      const buf = await resp.arrayBuffer();
      const imageId = wb.addImage({
        buffer: buf,
        extension: 'png',
      });
      ws.addImage(imageId, {
        tl: { col: 0.18, row: 0.2 },
        ext: { width: 155, height: 52 },
      });
    }
  } catch (err) {
    console.warn('No se pudo incrustar el logo en Excel:', err);
  }

  // ── 2. ENCABEZADO INSTITUCIONAL (Filas 1–4) ──
  ws.getRow(1).height = 24;
  ws.getRow(2).height = 20;
  ws.getRow(3).height = 20;
  ws.getRow(4).height = 22;
  ws.getRow(5).height = 8;

  for (let r = 1; r <= 4; r++) {
    for (let c = 1; c <= columns.length; c++) {
      ws.getCell(r, c).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: r === 4 ? 'FFEBF2FA' : 'FFFFFFFF' },
      };
    }
  }

  ws.mergeCells(`C1:${lastColLetter}1`);
  const titleCell = ws.getCell('C1');
  titleCell.value = 'SANATORIO ARGENTINO — PADRÓN DE PRESTADORES MÉDICOS';
  titleCell.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FF1E5FA6' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left' };

  const now = new Date();
  const fechaStr = `${now.toLocaleDateString('es-AR')} ${now.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} hs`;
  ws.mergeCells(`C2:${lastColLetter}2`);
  const subCell = ws.getCell('C2');
  subCell.value = `Sistema Integral de Gestión RRHH & Prestadores • Emitido el ${fechaStr} • Total exportado: ${doctors.length.toLocaleString('es-AR')} profesionales`;
  subCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF475569' } };
  subCell.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.mergeCells(`C3:${lastColLetter}3`);
  const sub2Cell = ws.getCell('C3');
  sub2Cell.value = 'Innovación y Transformación Digital — Calidad QOAG';
  sub2Cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E5FA6' } };
  sub2Cell.alignment = { vertical: 'middle', horizontal: 'left' };

  ws.mergeCells(`A4:${lastColLetter}4`);
  const filterText = activeFiltersMeta.length > 0
    ? `FILTROS APLICADOS:  ${activeFiltersMeta.map(f => `${f.label}: ${f.value}`).join('   |   ')}`
    : 'FILTROS APLICADOS:  Padrón completo (sin filtros restrictivos)';
  const filterCell = ws.getCell('A4');
  filterCell.value = filterText;
  filterCell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0F172A' } };
  filterCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  for (let c = 1; c <= columns.length; c++) {
    ws.getCell(4, c).border = {
      top: { style: 'thin', color: { argb: 'FFBFDBFE' } },
      bottom: { style: 'medium', color: { argb: 'FF1E5FA6' } },
    };
  }

  // ── 3. TARJETAS KPI RESUMEN DE LA EXPORTACIÓN (Filas 6–7) ──
  const activos = doctors.filter(d => d.estado_actividad === 'Activo').length;
  const baja = doctors.filter(d => d.estado_actividad === 'Baja Frecuencia').length;
  const inactivos = doctors.filter(d => d.estado_actividad === 'Inactivo').length;
  const soloGuardia = doctors.filter(d => d.es_solo_guardia).length;
  const conCuil = doctors.filter(d => Boolean(d.cuil)).length;
  const conSeguro = doctors.filter(d => Boolean(d.seguro)).length;

  const kpiCards = [
    { startCol: 1, endCol: 2, label: 'TOTAL EXPORTADOS', value: doctors.length, bg: 'FFEBF2FA', fg: 'FF1E5FA6' },
    { startCol: 3, endCol: 4, label: 'ACTIVOS (≤ 90 DÍAS)', value: activos, bg: 'FFDCFCE7', fg: 'FF15803D' },
    { startCol: 5, endCol: 6, label: 'BAJA FRECUENCIA', value: baja, bg: 'FFFEF3C7', fg: 'FFB45309' },
    { startCol: 7, endCol: 8, label: 'INACTIVOS / HISTÓRICOS', value: inactivos, bg: 'FFFEE2E2', fg: 'FFB91C1C' },
    { startCol: 9, endCol: 10, label: 'SOLO DE GUARDIA', value: soloGuardia, bg: 'FFFFFBEB', fg: 'FFB45309' },
    { startCol: 11, endCol: 12, label: 'CON CUIL / CUIT', value: conCuil, bg: 'FFF1F5F9', fg: 'FF334155' },
    { startCol: 13, endCol: 14, label: 'CON SEGURO RC', value: conSeguro, bg: 'FFE0F2FE', fg: 'FF0369A1' },
  ];

  ws.getRow(6).height = 17;
  ws.getRow(7).height = 24;
  ws.getRow(8).height = 8;

  for (const k of kpiCards) {
    ws.mergeCells(6, k.startCol, 6, k.endCol);
    ws.mergeCells(7, k.startCol, 7, k.endCol);
    const lblCell = ws.getCell(6, k.startCol);
    const valCell = ws.getCell(7, k.startCol);
    lblCell.value = k.label;
    lblCell.font = { name: 'Calibri', size: 8.5, bold: true, color: { argb: k.fg } };
    lblCell.alignment = { vertical: 'middle', horizontal: 'center' };
    valCell.value = k.value;
    valCell.numFmt = '#,##0';
    valCell.font = { name: 'Calibri', size: 13, bold: true, color: { argb: k.fg } };
    valCell.alignment = { vertical: 'middle', horizontal: 'center' };

    for (let r = 6; r <= 7; r++) {
      for (let c = k.startCol; c <= k.endCol; c++) {
        ws.getCell(r, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: k.bg } };
        ws.getCell(r, c).border = {
          top: r === 6 ? { style: 'thin', color: { argb: 'FFCBD5E1' } } : undefined,
          bottom: r === 7 ? { style: 'thin', color: { argb: 'FFCBD5E1' } } : undefined,
          left: c === k.startCol ? { style: 'thin', color: { argb: 'FFCBD5E1' } } : undefined,
          right: c === k.endCol ? { style: 'thin', color: { argb: 'FFCBD5E1' } } : undefined,
        };
      }
    }
  }

  // ── 4. ENCABEZADOS DE LA TABLA PRINCIPAL (Fila 9) ──
  const headerRow = ws.getRow(9);
  headerRow.height = 28;
  columns.forEach((col, i) => {
    const cell = headerRow.getCell(i + 1);
    cell.value = col.header;
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E5FA6' } };
    cell.alignment = { vertical: 'middle', horizontal: i === 0 || col.key === 'atenciones' ? 'center' : 'left', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E5FA6' } },
      bottom: { style: 'medium', color: { argb: 'FF0F172A' } },
      left: { style: 'thin', color: { argb: 'FF3B82C4' } },
      right: { style: 'thin', color: { argb: 'FF3B82C4' } },
    };
  });

  // ── 5. FILAS DE DATOS (Filas 10..N) ──
  doctors.forEach((d, idx) => {
    const rowNum = 10 + idx;
    const row = ws.getRow(rowNum);
    row.height = 21;

    const secs = (d.especialidades_secundarias || (d.especialidades || []).slice(1))
      .map(e => `${e.nombre} (${e.cantidad || 0})`)
      .join(', ');

    const guardiaConvText = d.guardia_oficial_convenios
      ? `${d.guardia_servicio} — ${d.guardia_franja}`
      : '—';

    const rowValues = [
      idx + 1,
      d.nombre || '',
      d.matricula || '',
      String(d.especialidad_principal || '').replace(/\*+/g, '').trim(),
      secs,
      d.profesion_salus || '',
      d.estado_actividad || '',
      d.modalidad_atencion || (d.es_solo_guardia ? 'Solo Guardia' : 'Consultorio / Programado'),
      guardiaConvText,
      d.guardia_cargo || (d.es_jefe_servicio ? 'Jefe de servicio' : ''),
      (d.sedes || []).map(s => `${s.sede} (${s.cantidad})`).join(' | '),
      d.cuil || '',
      d.dni || d.nif || '',
      formatDateAR(d.fecha_nacimiento),
      calcEdad(d.fecha_nacimiento),
      d.razon_social || '',
      d.direccion || '',
      d.seguro || '',
      formatDateAR(d.seguro_vencimiento),
      d.nro_sss || '',
      formatDateAR(d.primera_atencion),
      formatDateAR(d.ultima_atencion),
      formatAntiguedad(d.primera_atencion, d.ultima_atencion),
      d.total_atenciones || 0,
      summarizeActividades(d.actividades_salus),
      d.total_liquidaciones > 0 ? `Sí (${d.total_liquidaciones})` : 'No',
      d.alquila_consultorio
        ? (d.alquileres_salus || []).map(a => `${a.sede}${a.importe > 0 ? ` ($${a.importe.toLocaleString('es-AR')})` : ''}`).join(' | ')
        : 'No',
      d.telefono || '',
      d.email || '',
    ];

    const isZebra = idx % 2 === 1;
    rowValues.forEach((val, cIdx) => {
      const colKey = columns[cIdx]?.key;
      const cell = row.getCell(cIdx + 1);
      cell.value = val;
      cell.font = { name: 'Calibri', size: 9.5, color: { argb: 'FF1E293B' } };
      cell.alignment = {
        vertical: 'middle',
        horizontal:
          colKey === 'idx' || colKey === 'fecha_nacimiento' || colKey === 'edad'
            ? 'center'
            : colKey === 'atenciones'
            ? 'right'
            : 'left',
      };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isZebra ? 'FFF8FAFC' : 'FFFFFFFF' },
      };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
        right: { style: 'thin', color: { argb: 'FFF1F5F9' } },
      };

      if (colKey === 'nombre') {
        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF0F172A' } };
      }
      if (colKey === 'atenciones') {
        cell.numFmt = '#,##0';
        cell.font = { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF1E5FA6' } };
      }
      // Color semántico en Estado
      if (colKey === 'estado') {
        cell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (val === 'Activo') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDCFCE7' } };
          cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FF15803D' } };
        } else if (val === 'Baja Frecuencia') {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF3C7' } };
          cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFB45309' } };
        } else {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEE2E2' } };
          cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFB91C1C' } };
        }
      }
      // Destacar Solo Guardia
      if (colKey === 'modalidad' && val === 'Solo Guardia') {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFFBEB' } };
        cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFB45309' } };
      }
    });
  });

  // AutoFilter sobre la tabla de datos
  ws.autoFilter = {
    from: { row: 9, column: 1 },
    to: { row: Math.max(9, 9 + doctors.length), column: columns.length },
  };

  // ── 6. PIE INSTITUCIONAL OBLIGATORIO: "Innovación y Transformación Digital" ──
  const footerStart = 10 + doctors.length + 1;
  ws.getRow(footerStart).height = 24;
  ws.getRow(footerStart + 1).height = 18;

  ws.mergeCells(`A${footerStart}:${lastColLetter}${footerStart}`);
  const footMain = ws.getCell(`A${footerStart}`);
  footMain.value = 'SANATORIO ARGENTINO  •  INNOVACIÓN Y TRANSFORMACIÓN DIGITAL';
  footMain.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FF1E5FA6' } };
  footMain.alignment = { vertical: 'middle', horizontal: 'center' };
  for (let c = 1; c <= columns.length; c++) {
    ws.getCell(footerStart, c).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEBF2FA' } };
    ws.getCell(footerStart, c).border = {
      top: { style: 'medium', color: { argb: 'FF1E5FA6' } },
      bottom: { style: 'thin', color: { argb: 'FFBFDBFE' } },
    };
  }

  ws.mergeCells(`A${footerStart + 1}:${lastColLetter}${footerStart + 1}`);
  const footSub = ws.getCell(`A${footerStart + 1}`);
  footSub.value = `Documento generado automáticamente desde el Portal RRHH & Prestadores • ${fechaStr} • ${doctors.length.toLocaleString('es-AR')} registros exportados`;
  footSub.font = { name: 'Calibri', size: 8.5, italic: true, color: { argb: 'FF64748B' } };
  footSub.alignment = { vertical: 'middle', horizontal: 'center' };

  // Generar y descargar archivo con nombre descriptivo de filtros
  const filterSlug = activeFiltersMeta.length > 0
    ? '_' + activeFiltersMeta.slice(0, 2).map(f => cleanNameForFile(f.value)).filter(Boolean).join('_')
    : '_Completo';
  const dateTag = now.toISOString().split('T')[0];
  const fileName = `Sanatorio_Argentino_Padron${filterSlug}_${dateTag}.xlsx`;

  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
