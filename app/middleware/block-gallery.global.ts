// Galeria tancada al públic: també es bloqueja la navegació dins de l'app (sense passar pel servidor)
const GALLERY = /^\/(?:(?:es|en)\/)?gallery(?:\/|$)/i;

export default defineNuxtRouteMiddleware((to) => {
  if (GALLERY.test(to.path)) {
    return abortNavigation(createError({ statusCode: 404, statusMessage: "Not Found", fatal: true }));
  }
});
