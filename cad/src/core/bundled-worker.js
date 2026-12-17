const base = import.meta.env.DEV ? './designs/mobile-archive-01/' : './';
export default new URL(base + __CAD_BUNDLED_WORKER__, document.baseURI).href;
