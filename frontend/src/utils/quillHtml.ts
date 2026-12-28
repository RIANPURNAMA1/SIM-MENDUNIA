export const cleanQuillHtml = (html: string | null | undefined) =>
  (html ?? '')
    .replace(/&nbsp;/g, ' ')
    .replace(/<p(?:\s[^>]*)?>(?:\s|&nbsp;|<br\s*\/?>)*<\/p>/gi, '')

/** Editor menyimpan "<p><br></p>" untuk isi kosong. True bila benar-benar ada teks atau media. */
export const adaIsiHtml = (html: string | null | undefined): boolean =>
  /<(img|iframe|video|audio)\b/i.test(html ?? '')
  || (html ?? '').replace(/<[^>]*>/g, '').replace(/&nbsp;|\u200b|\ufeff/gi, '').trim() !== ''
