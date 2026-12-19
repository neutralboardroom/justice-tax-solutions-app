'use strict';

const MAX_FILE_SIZE_BYTES = 20 * 1024 * 1024;
const MAX_FILES_PER_REQUEST = 10;
const MAX_FILE_SIZE_MB = MAX_FILE_SIZE_BYTES / (1024 * 1024);

const UPLOAD_LIMITS = Object.freeze({
  fileSize: MAX_FILE_SIZE_BYTES,
  files: MAX_FILES_PER_REQUEST
});

function wantsSpanish(request) {
  const header = String((request && request.headers && request.headers['accept-language']) || '').toLowerCase();
  return header.startsWith('es') || header.includes(',es') || header.includes(';es');
}

function uploadErrorCode(error) {
  const code = String((error && error.code) || '').toUpperCase();
  switch (code) {
    case 'LIMIT_FILE_SIZE': return 'upload_file_too_large';
    case 'LIMIT_FILE_COUNT': return 'upload_too_many_files';
    case 'LIMIT_UNEXPECTED_FILE': return 'upload_unexpected_file_field';
    case 'LIMIT_FIELD_KEY':
    case 'LIMIT_FIELD_VALUE':
    case 'LIMIT_FIELD_COUNT':
    case 'LIMIT_PART_COUNT': return 'upload_form_too_large';
    default: return 'upload_could_not_be_read';
  }
}

function uploadErrorPayload(error, request) {
  const spanish = wantsSpanish(request);
  const code = uploadErrorCode(error);
  const messages = {
    upload_file_too_large: {
      en: `One selected file is larger than ${MAX_FILE_SIZE_MB} MB. Choose a smaller copy and try again.`,
      es: `Un archivo seleccionado supera ${MAX_FILE_SIZE_MB} MB. Elija una copia más pequeña e inténtelo de nuevo.`
    },
    upload_too_many_files: {
      en: `You can add up to ${MAX_FILES_PER_REQUEST} files at one time. Remove extra files and try again.`,
      es: `Puede agregar hasta ${MAX_FILES_PER_REQUEST} archivos a la vez. Quite los archivos adicionales e inténtelo de nuevo.`
    },
    upload_unexpected_file_field: {
      en: 'The selected file could not be accepted in this upload area. Use the file chooser shown on the page and try again.',
      es: 'El archivo seleccionado no se pudo aceptar en esta sección. Use el selector de archivos que aparece en la página e inténtelo de nuevo.'
    },
    upload_form_too_large: {
      en: 'This upload contains more information than this page can safely accept at one time. Reduce the number of files or form entries and try again.',
      es: 'Esta carga contiene más información de la que esta página puede aceptar de forma segura a la vez. Reduzca la cantidad de archivos o datos e inténtelo de nuevo.'
    },
    upload_could_not_be_read: {
      en: 'We could not read this upload safely. Check the selected files and try again.',
      es: 'No pudimos leer esta carga de forma segura. Revise los archivos seleccionados e inténtelo de nuevo.'
    }
  };
  const selected = messages[code] || messages.upload_could_not_be_read;
  return {
    ok: false,
    code,
    error: spanish ? selected.es : selected.en,
    upload_limits: {
      maximum_file_size_mb: MAX_FILE_SIZE_MB,
      maximum_files_per_request: MAX_FILES_PER_REQUEST
    },
    filing_or_submission_status: 'not_submitted'
  };
}

function isMultipartRequest(request) {
  return /^multipart\/form-data\b/i.test(String((request && request.headers && request.headers['content-type']) || ''));
}

module.exports = {
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_REQUEST,
  MAX_FILE_SIZE_MB,
  UPLOAD_LIMITS,
  wantsSpanish,
  uploadErrorCode,
  uploadErrorPayload,
  isMultipartRequest
};
