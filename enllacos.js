/* Club Ciclista Gràcia · Configuració central dels enllaços
   ========================================================
   EDITA NOMÉS LES ADRECES ENTRE COMETES DE L'APARTAT 1.
   Mantén les comes, les cometes i els noms de l'esquerra.
   Els enllaços de notícies i rutes conserven la seva actualització automàtica.
   No hi afegeixis claus, tokens ni credencials: aquest fitxer és públic.
   ======================================================== */
(function () {
  "use strict";

  // 1. CONFIGURACIÓ EDITABLE DELS BOTONS
  const ENLLACOS = {

    // ----- PÀGINES DE LA WEB OFICIAL (WIX) -----
    // Inici de la web oficial
    inici: "https://www.ccgracia.org/",
    // Història del club (Wix)
    historia: "https://www.ccgracia.org/historiadelclub",
    // Centenari (Wix)
    centenari: "https://www.ccgracia.org/centenari",
    // Nutrició
    nutricio: "https://www.ccgracia.org/nutricio",
    // Blog: tota l’actualitat i enllaç de reserva de Vida de club
    actualitat: "https://www.ccgracia.org/reportatgesblog",
    // Butlletí: enllaç de reserva i peu
    butlleti: "https://www.ccgracia.org/butlleti",
    // Reportatges: enllaç de reserva
    reportatges: "https://www.ccgracia.org/sortidesespecials",
    // Col·laboradors i avantatges
    collaboradors: "https://www.ccgracia.org/col-laboradors",
    // Espai soci (Wix)
    espaiSoci: "https://www.ccgracia.org/espai-soci",
    // Fes-te soci (Wix)
    fesTeSoci: "https://www.ccgracia.org/fes-te-soci",
    // Calendari (Wix)
    calendariWeb: "https://www.ccgracia.org/rutes",
    // Grups ciclistes (Wix)
    grupsWeb: "https://www.ccgracia.org/grups",
    // Classificació (Wix)
    classificacio: "https://www.ccgracia.org/classificacio",
    // Normes de circulació i seguretat
    normesSeguretat: "https://www.ccgracia.org/normesdecirculacioiseguratat",

    // ----- PÀGINES DIRECTES DE GITHUB -----
    // Consola de sortides GPX — base també dels botons de grup i de pròximes sortides
    calendariConsola: "https://ccgracia.github.io/rutes-ccgracia/",
    // Grups ciclistes (HTML directe)
    grupsDirecte: "https://ccgracia.github.io/rutes-ccgracia/grups-ciclistes.html",
    // Fes-te soci (HTML directe)
    fesTeSociDirecte: "https://ccgracia.github.io/rutes-ccgracia/fes-te-soci.html",
    // Història del club (HTML directe)
    historiaDirecte: "https://ccgracia.github.io/rutes-ccgracia/historia-del-club.html",

    // ----- GESTIONS DEL SOCI -----
    // Accés a Playoff
    playoff: "https://ccgracia.playoffinformatica.com/app/autenticacion/login",

    // ----- DOCUMENTACIÓ DEL CLUB (ESPAI SOCI) -----
    // Estatuts del club
    estatuts: "https://drive.google.com/file/d/1qU2nHw7pSSNbZHUcfsrL4jGdZRvWlbZ8/view",
    // Junta Directiva
    juntaDirectiva: "https://drive.google.com/file/d/1G5mUSKu0zy0DGpV1IBKVSzyrxSoWA7eT/view?usp=sharing",
    // Carta de benvinguda · català
    benvingudaCat: "https://drive.google.com/open?id=1vumON-2F5iaZMONAQfKXQ66f1JOo0s63",
    // Carta de benvinguda · castellà
    benvingudaCast: "https://drive.google.com/open?id=1ikdg7r7xmX_9aY5ZPlmXXoLBhkmLgXXp",
    // Capitans / referents d’excursionisme
    referents: "https://drive.google.com/file/d/1d4_Sxp8-vz7GygabAcxCp9SbNkaKQU8z/view?usp=sharing",
    // Reglament d’excursionisme · català
    reglamentCat: "https://drive.google.com/file/d/1NVlk1xBkFfoNKmyBzkkKhW1e-XtQrjQJ/view?usp=sharing",
    // Reglament d’excursionisme · castellà
    reglamentCast: "https://drive.google.com/file/d/1jiejzSTKX5OqTEim4GpqITYHDDkLLcpB/view?usp=sharing",
    // Protocol davant les violències sexuals · català
    protocolCat: "https://drive.google.com/file/d/1ZfSsL-rEE0iIG7UCddqQOgUc5ouUWmor/view",
    // Protocol davant les violències sexuals · castellà
    protocolCast: "https://drive.google.com/file/d/1FFACSHF91uK48dkCQCYh3Tb2frjZY6Wt/view",
    // Documentació assemblea 2026
    assemblea2026: "https://drive.google.com/file/d/1XAhA0MJBMlGfHsUW31y7FQhks_Evgj4x/view?usp=sharing",
    // Documentació assemblea 2025
    assemblea2025: "https://docs.google.com/presentation/d/1Q5lSdx8fVXgQPBi8gueqFeuTOwPUKT9i/edit?usp=sharing&ouid=117268478070765262532&rtpof=true&sd=true",
    // Documentació assemblea 2024
    assemblea2024: "https://docs.google.com/presentation/d/1FuMeh3uDD5WetxZ6MUyPdGYubMaslX_K/edit?usp=sharing&ouid=117268478070765262532&rtpof=true&sd=true",

    // ----- CONTACTE I CORREU ELECTRÒNIC -----
    // Correu general del club
    correu: "mailto:ccgracia@ccgracia.org",
    // Telèfon de contacte
    telefon: "tel:+34934151842",
    // Consulta de llicències
    llicencia: "mailto:ccgracia@ccgracia.org?subject=Llic%C3%A8ncia%202027",
    // Consulta d’equipació
    equipacio: "mailto:ccgracia@ccgracia.org?subject=Equipaci%C3%B3",
    // Sol·licitud d’actes
    actes: "mailto:ccgracia@ccgracia.org?subject=Actes%20de%20les%20assemblees",
    // Accés a documentació
    accesDocuments: "mailto:ccgracia@ccgracia.org?subject=Acc%C3%A9s%20documentaci%C3%B3%20del%20club",
    // Informació per fer-se soci
    altaInfo: "mailto:ccgracia@ccgracia.org?subject=Vull%20fer-me%20soci%20del%20CCGr%C3%A0cia",
    // Consulta de grup
    consultaGrup: "mailto:ccgracia@ccgracia.org?subject=Quin%20grup%20em%20recomaneu%3F",
    // Consulta de ciclisme femení
    ciclismeFemeni: "mailto:ccgracia@ccgracia.org?subject=Ciclisme%20femen%C3%AD",
    // Records i propostes del centenari
    contacteCentenari: "mailto:ccgracia@ccgracia.org?subject=Centenari%202029%20-%20Records%20i%20propostes",

    // ----- METEOROLOGIA -----
    // Predicció Meteocat
    meteocat: "https://www.meteo.cat/prediccio/general",
    // Avisos AEMET
    aemet: "https://www.aemet.es/es/eltiempo/prediccion/avisos"

  };

  // 2. FUNCIONAMENT AUTOMÀTIC — NO CAL MODIFICAR AQUEST APARTAT
  function get(key, fallback) {
    if (!Object.prototype.hasOwnProperty.call(ENLLACOS, key)) return fallback;
    const value = ENLLACOS[key];
    if (typeof value !== "string" || !value.trim()) return fallback;
    try {
      const url = new URL(value.trim());
      if (!["https:", "mailto:", "tel:"].includes(url.protocol)) return fallback;
      if (url.protocol === "https:" && (url.username || url.password)) return fallback;
      if (key === "calendariConsola" && url.protocol !== "https:") return fallback;
      return value.trim();
    } catch (_) {
      return fallback;
    }
  }

  // Els grups i les temporades continuen identificats pels paràmetres originals.
  function calendarURL(group, season, fallback) {
    const url = new URL(get("calendariConsola", fallback || "./"), document.baseURI);
    if (group) url.searchParams.set("grup", group);
    else url.searchParams.delete("grup");
    if (season) url.searchParams.set("temporada", season);
    return url.href;
  }

  window.CCGRACIA_ENLLACOS = Object.freeze({ get, calendarURL });

  // S'aplica una sola vegada, abans dels scripts de notícies i de sortides.
  // Si el fitxer no es carrega, els href originals continuen disponibles.
  document.querySelectorAll("a[data-enllac]").forEach(function (boto) {
    const fallback = boto.getAttribute("href");
    if (boto.hasAttribute("data-grup")) {
      const group = boto.getAttribute("data-grup");
      const configured = get("calendariConsola", null);
      if (configured !== null) boto.setAttribute("href", calendarURL(group, null, fallback));
      return;
    }
    const adreca = get(boto.getAttribute("data-enllac"), fallback);
    if (adreca) boto.setAttribute("href", adreca);
  });
})();
