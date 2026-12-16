// Galeria tancada al públic: qualsevol petició a /gallery (en qualsevol idioma) respon 404
const GALLERY = /^\/(?:(?:es|en)\/)?gallery(?:\/|$)/i;

export default defineEventHandler((event) => {
  const { pathname } = getRequestURL(event);
  if (GALLERY.test(decodeURIComponent(pathname))) {
    throw createError({ statusCode: 404, statusMessage: "Not Found" });
  }
});
