import ComprobantesIngresoPrestamo, { listarComprobantesIngreso, guardarComprobanteIngreso, SelectorComprobanteIngreso } from './ComprobantesIngresoPrestamo';
import { localInitialsAvatar, ProtectedImage, ProtectedLink, ProtectedFrame } from './ProtectedAsset';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { supabase, authenticatedFetch as fetch, legacyAdminUser } from '../supabaseClient';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

/** Util para avatar de respaldo */
const avatarFallback = (s) => {
  const name = `${s?.nombre || ''} ${s?.apellido_paterno || ''}`.trim() || 'Socio';
  const bg = '0ea15a'; // tu verde
  return localInitialsAvatar(name, bg);
};

/** ======== FECHAS SIN DESFASE (no restar 1 día) ======== */
/** Detecta 'YYYY-MM-DD' estrictamente */
const isYMD = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Convierte 'YYYY-MM-DD' a Date en zona local sin usar UTC implícito */
const dateFromYMDLocal = (ymd) => {
  if (!isYMD(ymd)) return null;
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(y, m - 1, d); // <-- local, sin zona
};
/** Formatea bonito en español SIN desfase */
const fmtFecha = (v) => {
  if (!v) return '-';

  const dt = new Date(v);
  if (isNaN(dt.getTime())) return '-';

  const fecha = dt.toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  });

  return fecha.replace(/^\d{2}\s\w+/, (match) => {
    return match.charAt(0) + match.slice(1).replace(/\b\w/g, c => c.toUpperCase());
  });
};


/** Para inputs <input type="date"> SIN desfase */
const toDateInput = (v) => {
  if (!v) return '';
  if (isYMD(v)) return v;
  const dt = new Date(v);
  if (isNaN(dt.getTime())) return '';
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const d = String(dt.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};
/** Normaliza fechas vacías a null */
const cleanDate = (v) => (v && String(v).trim() ? v : null);

const onlyDigits = (v = '') => String(v).replace(/\D/g, '');
const onlyDigitsMax = (v = '', max = 999) => onlyDigits(v).slice(0, max);
const textoMayusculas = (valor = '') =>
  String(valor || '').trim().toUpperCase();

const correoMinusculas = (valor = '') =>
  String(valor || '').trim().toLowerCase();

const ESTADOS_MEXICO = [
  'AGUASCALIENTES',
  'BAJA CALIFORNIA',
  'BAJA CALIFORNIA SUR',
  'CAMPECHE',
  'CHIAPAS',
  'CHIHUAHUA',
  'CIUDAD DE MÉXICO',
  'COAHUILA',
  'COLIMA',
  'DURANGO',
  'ESTADO DE MÉXICO',
  'GUANAJUATO',
  'GUERRERO',
  'HIDALGO',
  'JALISCO',
  'MICHOACÁN',
  'MORELOS',
  'NAYARIT',
  'NUEVO LEÓN',
  'OAXACA',
  'PUEBLA',
  'QUERÉTARO',
  'QUINTANA ROO',
  'SAN LUIS POTOSÍ',
  'SINALOA',
  'SONORA',
  'TABASCO',
  'TAMAULIPAS',
  'TLAXCALA',
  'VERACRUZ',
  'YUCATÁN',
  'ZACATECAS',
];


// Catálogo municipal local, basado en el catálogo geoestadístico de INEGI.
// Fuente: https://github.com/cisnerosnow/json-estados-municipios-mexico/blob/master/estados-municipios.json (identificador del contenido: c4c3e5ec8744257b74431cdba29a4d6960cdb974).
const MUNICIPIOS_POR_ESTADO = {
  "AGUASCALIENTES": ["Aguascalientes", "Asientos", "Calvillo", "Cosío", "El Llano", "Jesús María", "Pabellón de Arteaga", "Rincón de Romos", "San Francisco de los Romo", "San José de Gracia", "Tepezalá"],
  "BAJA CALIFORNIA": ["Ensenada", "Mexicali", "Playas de Rosarito", "San Felipe", "San Quintín", "Tecate", "Tijuana"],
  "BAJA CALIFORNIA SUR": ["Comondú", "La Paz", "Loreto", "Los Cabos", "Mulegé"],
  "CAMPECHE": ["Calakmul", "Calkiní", "Campeche", "Candelaria", "Carmen", "Champotón", "Dzitbalché", "Escárcega", "Hecelchakán", "Hopelchén", "Palizada", "Seybaplaya", "Tenabo"],
  "CHIAPAS": ["Acacoyagua", "Acala", "Acapetahua", "Aldama", "Altamirano", "Amatán", "Amatenango de la Frontera", "Amatenango del Valle", "Ángel Albino Corzo", "Arriaga", "Bejucal de Ocampo", "Bella Vista", "Benemérito de las Américas", "Berriozábal", "Bochil", "Cacahoatán", "Capitán Luis Ángel Vidal", "Catazajá", "Chalchihuitán", "Chamula", "Chanal", "Chapultenango", "Chenalhó", "Chiapa de Corzo", "Chiapilla", "Chicoasén", "Chicomuselo", "Chilón", "Cintalapa de Figueroa", "Coapilla", "Comitán de Domínguez", "Copainalá", "El Bosque", "El Parral", "El Porvenir", "Emiliano Zapata", "Escuintla", "Francisco León", "Frontera Comalapa", "Frontera Hidalgo", "Honduras de la Sierra", "Huehuetán", "Huitiupán", "Huixtán", "Huixtla", "Ixhuatán", "Ixtacomitán", "Ixtapa", "Ixtapangajoya", "Jiquipilas", "Jitotol", "Juárez", "La Concordia", "La Grandeza", "La Independencia", "La Libertad", "La Trinitaria", "Larráinzar", "Las Margaritas", "Las Rosas", "Mapastepec", "Maravilla Tenejapa", "Marqués de Comillas", "Mazapa de Madero", "Mazatán", "Metapa", "Mezcalapa", "Mitontic", "Montecristo de Guerrero", "Motozintla", "Nicolás Ruíz", "Ocosingo", "Ocotepec", "Ocozocoautla de Espinosa", "Ostuacán", "Osumacinta", "Oxchuc", "Palenque", "Pantelhó", "Pantepec", "Pichucalco", "Pijijiapan", "Pueblo Nuevo Solistahuacán", "Rayón", "Reforma", "Rincón Chamula San Pedro", "Sabanilla", "Salto de Agua", "San Andrés Duraznal", "San Cristóbal de las Casas", "San Fernando", "San Juan Cancuc", "San Lucas", "Santiago el Pinar", "Siltepec", "Simojovel", "Sitalá", "Socoltenango", "Solosuchiapa", "Soyaló", "Suchiapa", "Suchiate", "Sunuapa", "Tapachula", "Tapalapa", "Tapilula", "Tecpatán", "Tenejapa", "Teopisca", "Tila", "Tonalá", "Totolapa", "Tumbalá", "Tuxtla Chico", "Tuxtla Gutiérrez", "Tuzantán", "Tzimol", "Unión Juárez", "Venustiano Carranza", "Villa Comaltitlán", "Villa Corzo", "Villaflores", "Yajalón", "Zinacantán"],
  "CHIHUAHUA": ["Ahumada", "Aldama", "Allende", "Aquiles Serdán", "Ascensión", "Bachíniva", "Balleza", "Batopilas de Manuel Gómez Morín", "Bocoyna", "Buenaventura", "Camargo", "Carichí", "Casas Grandes", "Chihuahua", "Chínipas", "Coronado", "Coyame del Sotol", "Cuauhtémoc", "Cusihuiriachi", "Delicias", "Dr. Belisario Domínguez", "El Tule", "Galeana", "Gómez Farías", "Gran Morelos", "Guachochi", "Guadalupe", "Guadalupe y Calvo", "Guazapares", "Guerrero", "Hidalgo del Parral", "Huejotitán", "Ignacio Zaragoza", "Janos", "Jiménez", "Juárez", "Julimes", "La Cruz", "López", "Madera", "Maguarichi", "Manuel Benavides", "Matachí", "Matamoros", "Meoqui", "Morelos", "Moris", "Namiquipa", "Nonoava", "Nuevo Casas Grandes", "Ocampo", "Ojinaga", "Praxedis G. Guerrero", "Riva Palacio", "Rosales", "San Francisco de Borja", "San Francisco de Conchos", "San Francisco del Oro", "Santa Bárbara", "Santa Isabel", "Satevó", "Saucillo", "Temósachic", "Urique", "Uruachi", "Valle de Zaragoza", "Valle del Rosario"],
  "CIUDAD DE MÉXICO": ["Álvaro Obregón", "Azcapotzalco", "Benito Juárez", "Coyoacán", "Cuajimalpa de Morelos", "Cuauhtémoc", "Gustavo A. Madero", "Iztacalco", "Iztapalapa", "La Magdalena Contreras", "Miguel Hidalgo", "Milpa Alta", "Tláhuac", "Tlalpan", "Venustiano Carranza", "Xochimilco"],
  "COAHUILA": ["Abasolo", "Acuña", "Allende", "Arteaga", "Candela", "Castaños", "Cuatro Ciénegas", "Escobedo", "Francisco I. Madero", "Frontera", "General Cepeda", "Guerrero", "Hidalgo", "Jiménez", "Juárez", "Lamadrid", "Matamoros", "Monclova", "Morelos", "Múzquiz", "Nadadores", "Nava", "Ocampo", "Parras", "Piedras Negras", "Progreso", "Ramos Arizpe", "Sabinas", "Sacramento", "Saltillo", "San Buenaventura", "San Juan de Sabinas", "San Pedro", "Sierra Mojada", "Torreón", "Viesca", "Villa Unión", "Zaragoza"],
  "COLIMA": ["Armería", "Colima", "Comala", "Coquimatlán", "Cuauhtémoc", "Ixtlahuacán", "Manzanillo", "Minatitlán", "Tecomán", "Villa de Álvarez"],
  "DURANGO": ["Canatlán", "Canelas", "Coneto de Comonfort", "Cuencamé", "Durango", "El Oro", "General Simón Bolívar", "Gómez Palacio", "Guadalupe Victoria", "Guanaceví", "Hidalgo", "Indé", "Lerdo", "Mapimí", "Mezquital", "Nazas", "Nombre de Dios", "Nuevo Ideal", "Ocampo", "Otáez", "Pánuco de Coronado", "Peñón Blanco", "Poanas", "Pueblo Nuevo", "Rodeo", "San Bernardo", "San Dimas", "San Juan de Guadalupe", "San Juan del Río", "San Luis del Cordero", "San Pedro del Gallo", "Santa Clara", "Santiago Papasquiaro", "Súchil", "Tamazula", "Tepehuanes", "Tlahualilo", "Topia", "Vicente Guerrero"],
  "ESTADO DE MÉXICO": ["Acambay de Ruíz Castañeda", "Acolman", "Aculco", "Almoloya de Alquisiras", "Almoloya de Juárez", "Almoloya del Río", "Amanalco", "Amatepec", "Amecameca", "Apaxco", "Atenco", "Atizapán", "Atizapán de Zaragoza", "Atlacomulco", "Atlautla", "Axapusco", "Ayapango", "Calimaya", "Capulhuac", "Chalco", "Chapa de Mota", "Chapultepec", "Chiautla", "Chicoloapan", "Chiconcuac", "Chimalhuacán", "Coacalco de Berriozábal", "Coatepec Harinas", "Cocotitlán", "Coyotepec", "Cuautitlán", "Cuautitlán Izcalli", "Donato Guerra", "Ecatepec de Morelos", "Ecatzingo", "El Oro", "Huehuetoca", "Hueypoxtla", "Huixquilucan", "Isidro Fabela", "Ixtapaluca", "Ixtapan de la Sal", "Ixtapan del Oro", "Ixtlahuaca", "Jaltenco", "Jilotepec", "Jilotzingo", "Jiquipilco", "Jocotitlán", "Joquicingo", "Juchitepec", "La Paz", "Lerma", "Luvianos", "Malinalco", "Melchor Ocampo", "Metepec", "Mexicaltzingo", "Morelos", "Naucalpan de Juárez", "Nextlalpan", "Nezahualcóyotl", "Nicolás Romero", "Nopaltepec", "Ocoyoacac", "Ocuilan", "Otumba", "Otzoloapan", "Otzolotepec", "Ozumba", "Papalotla", "Polotitlán", "Rayón", "San Antonio la Isla", "San Felipe del Progreso", "San José del Rincón", "San Martín de las Pirámides", "San Mateo Atenco", "San Simón de Guerrero", "Santo Tomás", "Soyaniquilpan de Juárez", "Sultepec", "Tecámac", "Tejupilco", "Temamatla", "Temascalapa", "Temascalcingo", "Temascaltepec", "Temoaya", "Tenancingo", "Tenango del Aire", "Tenango del Valle", "Teoloyucan", "Teotihuacán", "Tepetlaoxtoc", "Tepetlixpa", "Tepotzotlán", "Tequixquiac", "Texcaltitlán", "Texcalyacac", "Texcoco", "Tezoyuca", "Tianguistenco", "Timilpan", "Tlalmanalco", "Tlalnepantla de Baz", "Tlatlaya", "Toluca", "Tonanitla", "Tonatico", "Tultepec", "Tultitlán", "Valle de Bravo", "Valle de Chalco Solidaridad", "Villa de Allende", "Villa del Carbón", "Villa Guerrero", "Villa Victoria", "Xalatlaco", "Xonacatlán", "Zacazonapan", "Zacualpan", "Zinacantepec", "Zumpahuacán", "Zumpango"],
  "GUANAJUATO": ["Abasolo", "Acámbaro", "Apaseo el Alto", "Apaseo el Grande", "Atarjea", "Celaya", "Comonfort", "Coroneo", "Cortazar", "Cuerámaro", "Doctor Mora", "Dolores Hidalgo Cuna de la Independencia Nacional", "Guanajuato", "Huanímaro", "Irapuato", "Jaral del Progreso", "Jerécuaro", "León", "Manuel Doblado", "Moroleón", "Ocampo", "Pénjamo", "Pueblo Nuevo", "Purísima del Rincón", "Romita", "Salamanca", "Salvatierra", "San Diego de la Unión", "San Felipe", "San Francisco del Rincón", "San José de Iturbide", "San Luis de la Paz", "San Miguel de Allende", "Santa Catarina", "Santa Cruz de Juventino Rosas", "Santiago Maravatío", "Silao de la Victoria", "Tarandacuao", "Tarimoro", "Tierra Blanca", "Uriangato", "Valle de Santiago", "Victoria", "Villagrán", "Xichú", "Yuriria"],
  "GUERRERO": ["Acapulco de Juárez", "Acatepec", "Ahuacuotzingo", "Ajuchitlán del Progreso", "Alcozauca de Guerrero", "Alpoyeca", "Apaxtla de Castrejón", "Arcelia", "Atenango del Río", "Atlamajalcingo del Monte", "Atlixtac", "Atoyac de Álvarez", "Ayutla de los Libres", "Azoyú", "Benito Juárez", "Buenavista de Cuéllar", "Chilapa de Álvarez", "Chilpancingo de los Bravo", "Coahuayutla de José María Izazaga", "Cochoapa el Grande", "Cocula", "Copala", "Copalillo", "Copanatoyac", "Coyuca de Benítez", "Coyuca de Catalán", "Cuajinicuilapa", "Cualác", "Cuautepec", "Cuetzala del Progreso", "Cutzamala de Pinzón", "Eduardo Neri", "Florencio Villarreal", "General Canuto A. Neri", "General Heliodoro Castillo", "Huamuxtitlán", "Huitzuco de los Figueroa", "Iguala de la Independencia", "Igualapa", "Iliatenco", "Ixcateopan de Cuauhtémoc", "José Joaquín de Herrera", "Juan R. Escudero", "Juchitán", "La Unión de Isidoro Montes de Oca", "Las Vigas", "Leonardo Bravo", "Malinaltepec", "Marquelia", "Mártir de Cuilapan", "Metlatónoc", "Mochitlán", "Ñuu Savi", "Olinalá", "Ometepec", "Pedro Ascencio Alquisiras", "Petatlán", "Pilcaya", "Pungarabato", "Quechultenango", "San Luis Acatlán", "San Marcos", "San Miguel Totolapan", "San Nicolás", "Santa Cruz del Rincón", "Taxco de Alarcón", "Tecoanapa", "Técpan de Galeana", "Teloloapan", "Tepecoacuilco de Trujano", "Tetipac", "Tixtla de Guerrero", "Tlacoachistlahuaca", "Tlacoapa", "Tlalchapa", "Tlalixtaquilla de Maldonado", "Tlapa de Comonfort", "Tlapehuala", "Xalpatláhuac", "Xochihuehuetlán", "Xochistlahuaca", "Zapotitlán Tablas", "Zihuatanejo de Azueta", "Zirándaro", "Zitlala"],
  "HIDALGO": ["Acatlán", "Acaxochitlán", "Actopan", "Agua Blanca de Iturbide", "Ajacuba", "Alfajayucan", "Almoloya", "Apan", "Atitalaquia", "Atlapexco", "Atotonilco de Tula", "Atotonilco el Grande", "Calnali", "Cardonal", "Chapantongo", "Chapulhuacán", "Chilcuautla", "Cuautepec de Hinojosa", "El Arenal", "Eloxochitlán", "Emiliano Zapata", "Epazoyucan", "Francisco I. Madero", "Huasca de Ocampo", "Huautla", "Huazalingo", "Huehuetla", "Huejutla de Reyes", "Huichapan", "Ixmiquilpan", "Jacala de Ledezma", "Jaltocán", "Juárez Hidalgo", "La Misión", "Lolotla", "Metepec", "Metztitlán", "Mineral de la Reforma", "Mineral del Chico", "Mineral del Monte", "Mixquiahuala de Juárez", "Molango de Escamilla", "Nicolás Flores", "Nopala de Villagrán", "Omitlán de Juárez", "Pachuca de Soto", "Pacula", "Pisaflores", "Progreso de Obregón", "San Agustín Metzquititlán", "San Agustín Tlaxiaca", "San Bartolo Tutotepec", "San Felipe Orizatlán", "San Salvador", "Santiago de Anaya", "Santiago Tulantepec de Lugo Guerrero", "Singuilucan", "Tasquillo", "Tecozautla", "Tenango de Doria", "Tepeapulco", "Tepehuacán de Guerrero", "Tepeji del Río de Ocampo", "Tepetitlán", "Tetepango", "Tezontepec de Aldama", "Tianguistengo", "Tizayuca", "Tlahuelilpan", "Tlahuiltepa", "Tlanalapa", "Tlanchinol", "Tlaxcoapan", "Tolcayuca", "Tula de Allende", "Tulancingo de Bravo", "Villa de Tezontepec", "Xochiatipan", "Xochicoatlán", "Yahualica", "Zacualtipán de Ángeles", "Zapotlán de Juárez", "Zempoala", "Zimapán"],
  "JALISCO": ["Acatic", "Acatlán de Juárez", "Ahualulco de Mercado", "Amacueca", "Amatitán", "Ameca", "Arandas", "Atemajac de Brizuela", "Atengo", "Atenguillo", "Atotonilco el Alto", "Atoyac", "Autlán de Navarro", "Ayotlán", "Ayutla", "Bolaños", "Cabo Corrientes", "Cañadas de Obregón", "Casimiro Castillo", "Chapala", "Chimaltitán", "Chiquilistlán", "Cihuatlán", "Cocula", "Colotlán", "Concepción de Buenos Aires", "Cuautitlán de García Barragán", "Cuautla", "Cuquío", "Degollado", "Ejutla", "El Arenal", "El Grullo", "El Limón", "El Salto", "Encarnación de Díaz", "Etzatlán", "Gómez Farías", "Guachinango", "Guadalajara", "Hostotipaquillo", "Huejúcar", "Huejuquilla el Alto", "Ixtlahuacán de los Membrillos", "Ixtlahuacán del Río", "Jalostotitlán", "Jamay", "Jesús María", "Jilotlán de los Dolores", "Jocotepec", "Juanacatlán", "Juchitlán", "La Barca", "La Huerta", "La Manzanilla de la Paz", "Lagos de Moreno", "Magdalena", "Mascota", "Mazamitla", "Mexticacán", "Mezquitic", "Mixtlán", "Ocotlán", "Ojuelos de Jalisco", "Pihuamo", "Poncitlán", "Puerto Vallarta", "Quitupan", "San Cristóbal de la Barranca", "San Diego de Alejandría", "San Gabriel", "San Ignacio Cerro Gordo", "San Juan de los Lagos", "San Juanito de Escobedo", "San Julián", "San Marcos", "San Martín de Bolaños", "San Martín Hidalgo", "San Miguel el Alto", "San Pedro Tlaquepaque", "San Sebastián del Oeste", "Santa María de los Ángeles", "Santa María del Oro", "Sayula", "Tala", "Talpa de Allende", "Tamazula de Gordiano", "Tapalpa", "Tecalitlán", "Techaluta de Montenegro", "Tecolotlán", "Tenamaxtlán", "Teocaltiche", "Teocuitatlán de Corona", "Tepatitlán de Morelos", "Tequila", "Teuchitlán", "Tizapán el Alto", "Tlajomulco de Zúñiga", "Tolimán", "Tomatlán", "Tonalá", "Tonaya", "Tonila", "Totatiche", "Tototlán", "Tuxcacuesco", "Tuxcueca", "Tuxpan", "Unión de San Antonio", "Unión de Tula", "Valle de Guadalupe", "Valle de Juárez", "Villa Corona", "Villa Guerrero", "Villa Hidalgo", "Villa Purificación", "Yahualica de González Gallo", "Zacoalco de Torres", "Zapopan", "Zapotiltic", "Zapotitlán de Vadillo", "Zapotlán del Rey", "Zapotlán el Grande", "Zapotlanejo"],
  "MICHOACÁN": ["Acuitzio", "Aguililla", "Álvaro Obregón", "Angamacutiro", "Angangueo", "Apatzingán", "Aporo", "Aquila", "Ario", "Arteaga", "Briseñas", "Buenavista", "Carácuaro", "Charapan", "Charo", "Chavinda", "Cherán", "Chilchota", "Chinicuila", "Chucándiro", "Churintzio", "Churumuco", "Coahuayana", "Coalcomán de Vázquez Pallares", "Coeneo", "Cojumatlán de Régules", "Contepec", "Copándaro", "Cotija", "Cuitzeo", "Ecuandureo", "Epitacio Huerta", "Erongarícuaro", "Gabriel Zamora", "Hidalgo", "Huandacareo", "Huaniqueo", "Huetamo", "Huiramba", "Indaparapeo", "Irimbo", "Ixtlán", "Jacona", "Jiménez", "Jiquilpan", "José Sixto Verduzco", "Juárez", "Jungapeo", "La Huacana", "La Piedad", "Lagunillas", "Lázaro Cárdenas", "Los Reyes", "Madero", "Maravatío", "Marcos Castellanos", "Morelia", "Morelos", "Múgica", "Nahuatzen", "Nocupétaro", "Nuevo Parangaricutiro", "Nuevo Urecho", "Numarán", "Ocampo", "Pajacuarán", "Panindícuaro", "Paracho", "Parácuaro", "Pátzcuaro", "Penjamillo", "Peribán", "Purépero", "Puruándiro", "Queréndaro", "Quiroga", "Sahuayo", "Salvador Escalante", "San Lucas", "Santa Ana Maya", "Senguio", "Susupuato", "Tacámbaro", "Tancítaro", "Tangamandapio", "Tangancícuaro", "Tanhuato", "Taretan", "Tarímbaro", "Tepalcatepec", "Tingambato", "Tingüindín", "Tiquicheo de Nicolás Romero", "Tlalpujahua", "Tlazazalca", "Tocumbo", "Tumbiscatío", "Turicato", "Tuxpan", "Tuzantla", "Tzintzuntzan", "Tzitzio", "Uruapan", "Venustiano Carranza", "Villamar", "Vista Hermosa", "Yurécuaro", "Zacapu", "Zamora", "Zináparo", "Zinapécuaro", "Ziracuaretiro", "Zitácuaro"],
  "MORELOS": ["Amacuzac", "Atlatlahucan", "Axochiapan", "Ayala", "Coatetelco", "Coatlán del Río", "Cuautla", "Cuernavaca", "Emiliano Zapata", "Hueyapan", "Huitzilac", "Jantetelco", "Jiutepec", "Jojutla", "Jonacatepec de Leandro Valle", "Mazatepec", "Miacatlán", "Ocuituco", "Puente de Ixtla", "Temixco", "Temoac", "Tepalcingo", "Tepoztlán", "Tetecala", "Tetela del Volcán", "Tlalnepantla", "Tlaltizapán de Zapata", "Tlaquiltenango", "Tlayacapan", "Totolapan", "Xochitepec", "Xoxocotla", "Yautepec", "Yecapixtla", "Zacatepec", "Zacualpan de Amilpas"],
  "NAYARIT": ["Acaponeta", "Ahuacatlán", "Amatlán de Cañas", "Bahía de Banderas", "Compostela", "Del Nayar", "Huajicori", "Ixtlán del Río", "Jala", "La Yesca", "Rosamorada", "Ruíz", "San Blas", "San Pedro Lagunillas", "Santa María del Oro", "Santiago Ixcuintla", "Tecuala", "Tepic", "Tuxpan", "Xalisco"],
  "NUEVO LEÓN": ["Abasolo", "Agualeguas", "Allende", "Anáhuac", "Apodaca", "Aramberri", "Bustamante", "Cadereyta Jiménez", "Cerralvo", "China", "Ciénega de Flores", "Doctor Arroyo", "Doctor Coss", "Doctor González", "El Carmen", "Galeana", "García", "General Bravo", "General Escobedo", "General Terán", "General Treviño", "General Zaragoza", "General Zuazua", "Guadalupe", "Hidalgo", "Higueras", "Hualahuises", "Iturbide", "Juárez", "Lampazos de Naranjo", "Linares", "Los Aldamas", "Los Herreras", "Los Ramones", "Marín", "Melchor Ocampo", "Mier y Noriega", "Mina", "Montemorelos", "Monterrey", "Parás", "Pesquería", "Rayones", "Sabinas Hidalgo", "Salinas Victoria", "San Nicolás de los Garza", "San Pedro Garza García", "Santa Catarina", "Santiago", "Vallecillo", "Villaldama"],
  "OAXACA": ["Abejones", "Acatlán de Pérez Figueroa", "Ánimas Trujano", "Asunción Cacalotepec", "Asunción Cuyotepeji", "Asunción Ixtaltepec", "Asunción Nochixtlán", "Asunción Ocotlán", "Asunción Tlacolulita", "Ayoquezco de Aldama", "Ayotzintepec", "Calihualá", "Candelaria Loxicha", "Capulálpam de Méndez", "Chahuites", "Chalcatongo de Hidalgo", "Chiquihuitlán de Benito Juárez", "Ciénega de Zimatlán", "Ciudad Ixtepec", "Coatecas Altas", "Coicoyán de las Flores", "Concepción Buenavista", "Concepción Pápalo", "Constancia del Rosario", "Cosolapa", "Cosoltepec", "Cuilápam de Guerrero", "Cuyamecalco Villa de Zaragoza", "El Barrio de la Soledad", "El Espinal", "Eloxochitlán de Flores Magón", "Fresnillo de Trujano", "Guadalupe de Ramírez", "Guadalupe Etla", "Guelatao de Juárez", "Guevea de Humboldt", "Heroica Ciudad de Ejutla de Crespo", "Heroica Ciudad de Huajuapan de León", "Heroica Ciudad de Juchitán de Zaragoza", "Heroica Ciudad de Miahuatlán de Porfirio Díaz", "Heroica Ciudad de Tlaxiaco", "Heroica Villa de San Blas Atempa", "Heroica Villa Tezoatlán de Segura y Luna, Cuna de la Independencia de Oaxaca", "Heroico San Martín de los Cansecos", "Huautepec", "Huautla de Jiménez", "Ixpantepec Nieves", "Ixtlán de Juárez", "La Compañía", "La Pe", "La Reforma", "La Trinidad Vista Hermosa", "Loma Bonita", "Magdalena Apasco", "Magdalena Jaltepec", "Magdalena Mixtepec", "Magdalena Ocotlán", "Magdalena Peñasco", "Magdalena Teitipac", "Magdalena Tequisistlán", "Magdalena Tlacotepec", "Magdalena Yodocono de Porfirio Díaz", "Magdalena Zahuatlán", "Mariscala de Juárez", "Mártires de Tacubaya", "Matías Romero Avendaño", "Mazatlán Villa de Flores", "Mesones Hidalgo", "Mixistlán de la Reforma", "Monjas", "Natividad", "Nazareno Etla", "Nejapa de Madero", "Nuevo Zoquiápam", "Oaxaca de Juárez", "Ocotlán de Morelos", "Pinotepa de Don Luis", "Pluma Hidalgo", "Putla Villa de Guerrero", "Reforma de Pineda", "Reyes Etla", "Rojas de Cuauhtémoc", "Salina Cruz", "San Agustín Amatengo", "San Agustín Atenango", "San Agustín Chayuco", "San Agustín de las Juntas", "San Agustín Etla", "San Agustín Loxicha", "San Agustín Tlacotepec", "San Agustín Yatareni", "San Andrés Cabecera Nueva", "San Andrés Dinicuiti", "San Andrés Huaxpaltepec", "San Andrés Huayápam", "San Andrés Ixtlahuaca", "San Andrés Lagunas", "San Andrés Nuxiño", "San Andrés Paxtlán", "San Andrés Sinaxtla", "San Andrés Solaga", "San Andrés Teotilálpam", "San Andrés Tepetlapa", "San Andrés Yaá", "San Andrés Zabache", "San Andrés Zautla", "San Antonino Castillo Velasco", "San Antonino el Alto", "San Antonino Monte Verde", "San Antonio Acutla", "San Antonio de la Cal", "San Antonio Huitepec", "San Antonio Nanahuatípam", "San Antonio Sinicahua", "San Antonio Tepetlapa", "San Baltazar Chichicápam", "San Baltazar Loxicha", "San Baltazar Yatzachi el Bajo", "San Bartolo Coyotepec", "San Bartolo Soyaltepec", "San Bartolo Yautepec", "San Bartolomé Ayautla", "San Bartolomé Loxicha", "San Bartolomé Quialana", "San Bartolomé Yucuañe", "San Bartolomé Zoogocho", "San Bernardo Mixtepec", "San Carlos Yautepec", "San Cristóbal Amatlán", "San Cristóbal Amoltepec", "San Cristóbal Lachirioag", "San Cristóbal Suchixtlahuaca", "San Dionisio del Mar", "San Dionisio Ocotepec", "San Dionisio Ocotlán", "San Esteban Atatlahuca", "San Felipe Jalapa de Díaz", "San Felipe Tejalápam", "San Felipe Usila", "San Francisco Cahuacuá", "San Francisco Cajonos", "San Francisco Chapulapa", "San Francisco Chindúa", "San Francisco del Mar", "San Francisco Huehuetlán", "San Francisco Ixhuatán", "San Francisco Jaltepetongo", "San Francisco Lachigoló", "San Francisco Logueche", "San Francisco Nuxaño", "San Francisco Ozolotepec", "San Francisco Sola", "San Francisco Telixtlahuaca", "San Francisco Teopan", "San Francisco Tlapancingo", "San Gabriel Mixtepec", "San Ildefonso Amatlán", "San Ildefonso Sola", "San Ildefonso Villa Alta", "San Jacinto Amilpas", "San Jacinto Tlacotepec", "San Jerónimo Coatlán", "San Jerónimo Silacayoapilla", "San Jerónimo Sosola", "San Jerónimo Taviche", "San Jerónimo Tecóatl", "San Jerónimo Tlacochahuaya", "San Jorge Nuchita", "San José Ayuquila", "San José Chiltepec", "San José del Peñasco", "San José del Progreso", "San José Estancia Grande", "San José Independencia", "San José Lachiguiri", "San José Tenango", "San Juan Achiutla", "San Juan Atepec", "San Juan Bautista Atatlahuca", "San Juan Bautista Coixtlahuaca", "San Juan Bautista Cuicatlán", "San Juan Bautista Guelache", "San Juan Bautista Jayacatlán", "San Juan Bautista Lo de Soto", "San Juan Bautista Suchitepec", "San Juan Bautista Tlachichilco", "San Juan Bautista Tlacoatzintepec", "San Juan Bautista Tuxtepec", "San Juan Bautista Valle Nacional", "San Juan Cacahuatepec", "San Juan Chicomezúchil", "San Juan Chilateca", "San Juan Cieneguilla", "San Juan Coatzóspam", "San Juan Colorado", "San Juan Comaltepec", "San Juan Cotzocón", "San Juan de los Cués", "San Juan del Estado", "San Juan del Río", "San Juan Diuxi", "San Juan Evangelista Analco", "San Juan Guelavía", "San Juan Guichicovi", "San Juan Ihualtepec", "San Juan Juquila Mixes", "San Juan Juquila Vijanos", "San Juan Lachao", "San Juan Lachigalla", "San Juan Lajarcia", "San Juan Lalana", "San Juan Mazatlán", "San Juan Mixtepec (Distrito 08)", "San Juan Mixtepec (Distrito 26)", "San Juan Ñumí", "San Juan Ozolotepec", "San Juan Petlapa", "San Juan Quiahije", "San Juan Quiotepec", "San Juan Sayultepec", "San Juan Tabaá", "San Juan Tamazola", "San Juan Teita", "San Juan Teitipac", "San Juan Tepeuxila", "San Juan Teposcolula", "San Juan Yaeé", "San Juan Yatzona", "San Juan Yucuita", "San Lorenzo", "San Lorenzo Albarradas", "San Lorenzo Cacaotepec", "San Lorenzo Cuaunecuiltitla", "San Lorenzo Texmelúcan", "San Lorenzo Victoria", "San Lucas Camotlán", "San Lucas Ojitlán", "San Lucas Quiaviní", "San Lucas Zoquiápam", "San Luis Amatlán", "San Marcial Ozolotepec", "San Marcos Arteaga", "San Martín Huamelúlpam", "San Martín Itunyoso", "San Martín Lachilá", "San Martín Peras", "San Martín Tilcajete", "San Martín Toxpalan", "San Martín Zacatepec", "San Mateo Cajonos", "San Mateo del Mar", "San Mateo Etlatongo", "San Mateo Nejápam", "San Mateo Peñasco", "San Mateo Piñas", "San Mateo Río Hondo", "San Mateo Sindihui", "San Mateo Tlapiltepec", "San Mateo Yoloxochitlán", "San Mateo Yucutindoo", "San Melchor Betaza", "San Miguel Achiutla", "San Miguel Ahuehuetitlán", "San Miguel Aloápam", "San Miguel Amatitlán", "San Miguel Amatlán", "San Miguel Chicahua", "San Miguel Chimalapa", "San Miguel Coatlán", "San Miguel del Puerto", "San Miguel del Río", "San Miguel Ejutla", "San Miguel el Grande", "San Miguel Huautla", "San Miguel Mixtepec", "San Miguel Panixtlahuaca", "San Miguel Peras", "San Miguel Piedras", "San Miguel Quetzaltepec", "San Miguel Santa Flor", "San Miguel Soyaltepec", "San Miguel Suchixtepec", "San Miguel Tecomatlán", "San Miguel Tenango", "San Miguel Tequixtepec", "San Miguel Tilquiápam", "San Miguel Tlacamama", "San Miguel Tlacotepec", "San Miguel Tulancingo", "San Miguel Yotao", "San Nicolás", "San Nicolás Hidalgo", "San Pablo Coatlán", "San Pablo Cuatro Venados", "San Pablo Etla", "San Pablo Huitzo", "San Pablo Huixtepec", "San Pablo Macuiltianguis", "San Pablo Tijaltepec", "San Pablo Villa de Mitla", "San Pablo Yaganiza", "San Pedro Amuzgos", "San Pedro Apóstol", "San Pedro Atoyac", "San Pedro Cajonos", "San Pedro Comitancillo", "San Pedro Coxcaltepec Cántaros", "San Pedro el Alto", "San Pedro Huamelula", "San Pedro Huilotepec", "San Pedro Ixcatlán", "San Pedro Ixtlahuaca", "San Pedro Jaltepetongo", "San Pedro Jicayán", "San Pedro Jocotipac", "San Pedro Juchatengo", "San Pedro Mártir", "San Pedro Mártir Quiechapa", "San Pedro Mártir Yucuxaco", "San Pedro Mixtepec (Distrito 22)", "San Pedro Mixtepec (Distrito 26)", "San Pedro Molinos", "San Pedro Nopala", "San Pedro Ocopetatillo", "San Pedro Ocotepec", "San Pedro Pochutla", "San Pedro Quiatoni", "San Pedro Sochiápam", "San Pedro Tapanatepec", "San Pedro Taviche", "San Pedro Teozacoalco", "San Pedro Teutila", "San Pedro Tidaá", "San Pedro Topiltepec", "San Pedro Totolápam", "San Pedro y San Pablo Ayutla", "San Pedro y San Pablo Teposcolula", "San Pedro y San Pablo Tequixtepec", "San Pedro Yaneri", "San Pedro Yólox", "San Pedro Yucunama", "San Raymundo Jalpan", "San Sebastián Abasolo", "San Sebastián Coatlán", "San Sebastián Ixcapa", "San Sebastián Nicananduta", "San Sebastián Río Hondo", "San Sebastián Tecomaxtlahuaca", "San Sebastián Teitipac", "San Sebastián Tutla", "San Simón Almolongas", "San Simón Zahuatlán", "San Vicente Coatlán", "San Vicente Lachixío", "San Vicente Nuñú", "Santa Ana", "Santa Ana Ateixtlahuaca", "Santa Ana Cuauhtémoc", "Santa Ana del Valle", "Santa Ana Tavela", "Santa Ana Tlapacoyan", "Santa Ana Yareni", "Santa Ana Zegache", "Santa Catalina Quierí", "Santa Catarina Cuixtla", "Santa Catarina Ixtepeji", "Santa Catarina Juquila", "Santa Catarina Lachatao", "Santa Catarina Loxicha", "Santa Catarina Mechoacán", "Santa Catarina Minas", "Santa Catarina Quiané", "Santa Catarina Quioquitani", "Santa Catarina Tayata", "Santa Catarina Ticuá", "Santa Catarina Yosonotú", "Santa Catarina Zapoquila", "Santa Cruz Acatepec", "Santa Cruz Amilpas", "Santa Cruz de Bravo", "Santa Cruz Itundujia", "Santa Cruz Mixtepec", "Santa Cruz Nundaco", "Santa Cruz Papalutla", "Santa Cruz Tacache de Mina", "Santa Cruz Tacahua", "Santa Cruz Tayata", "Santa Cruz Xitla", "Santa Cruz Xoxocotlán", "Santa Cruz Zenzontepec", "Santa Gertrudis", "Santa Inés de Zaragoza", "Santa Inés del Monte", "Santa Inés Yatzeche", "Santa Lucía del Camino", "Santa Lucía Miahuatlán", "Santa Lucía Monteverde", "Santa Lucía Ocotlán", "Santa Magdalena Jicotlán", "Santa María Alotepec", "Santa María Apazco", "Santa María Atzompa", "Santa María Camotlán", "Santa María Chachoápam", "Santa María Chilchotla", "Santa María Chimalapa", "Santa María Colotepec", "Santa María Cortijo", "Santa María Coyotepec", "Santa María del Rosario", "Santa María del Tule", "Santa María Ecatepec", "Santa María Guelacé", "Santa María Guienagati", "Santa María Huatulco", "Santa María Huazolotitlán", "Santa María Ipalapa", "Santa María Ixcatlán", "Santa María Jacatepec", "Santa María Jalapa del Marqués", "Santa María Jaltianguis", "Santa María la Asunción", "Santa María Lachixío", "Santa María Mixtequilla", "Santa María Nativitas", "Santa María Nduayaco", "Santa María Ozolotepec", "Santa María Pápalo", "Santa María Peñoles", "Santa María Petapa", "Santa María Quiegolani", "Santa María Sola", "Santa María Tataltepec", "Santa María Tecomavaca", "Santa María Temaxcalapa", "Santa María Temaxcaltepec", "Santa María Teopoxco", "Santa María Tepantlali", "Santa María Texcatitlán", "Santa María Tlahuitoltepec", "Santa María Tlalixtac", "Santa María Tonameca", "Santa María Totolapilla", "Santa María Xadani", "Santa María Yalina", "Santa María Yavesía", "Santa María Yolotepec", "Santa María Yosoyúa", "Santa María Yucuhiti", "Santa María Zacatepec", "Santa María Zaniza", "Santa María Zoquitlán", "Santiago Amoltepec", "Santiago Apoala", "Santiago Apóstol", "Santiago Astata", "Santiago Atitlán", "Santiago Ayuquililla", "Santiago Cacaloxtepec", "Santiago Camotlán", "Santiago Choápam", "Santiago Comaltepec", "Santiago del Río", "Santiago Huajolotitlán", "Santiago Huauclilla", "Santiago Ihuitlán Plumas", "Santiago Ixcuintepec", "Santiago Ixtayutla", "Santiago Jamiltepec", "Santiago Jocotepec", "Santiago Juxtlahuaca", "Santiago Lachiguiri", "Santiago Lalopa", "Santiago Laollaga", "Santiago Laxopa", "Santiago Llano Grande", "Santiago Matatlán", "Santiago Miltepec", "Santiago Minas", "Santiago Nacaltepec", "Santiago Nejapilla", "Santiago Niltepec", "Santiago Nundiche", "Santiago Nuyoó", "Santiago Pinotepa Nacional", "Santiago Suchilquitongo", "Santiago Tamazola", "Santiago Tapextla", "Santiago Tenango", "Santiago Tepetlapa", "Santiago Tetepec", "Santiago Texcalcingo", "Santiago Textitlán", "Santiago Tilantongo", "Santiago Tillo", "Santiago Tlazoyaltepec", "Santiago Xanica", "Santiago Xiacuí", "Santiago Yaitepec", "Santiago Yaveo", "Santiago Yolomécatl", "Santiago Yosondúa", "Santiago Yucuyachi", "Santiago Zacatepec", "Santiago Zoochila", "Santo Domingo Albarradas", "Santo Domingo Armenta", "Santo Domingo Chihuitán", "Santo Domingo de Morelos", "Santo Domingo Ingenio", "Santo Domingo Ixcatlán", "Santo Domingo Nuxaá", "Santo Domingo Ozolotepec", "Santo Domingo Petapa", "Santo Domingo Roayaga", "Santo Domingo Tehuantepec", "Santo Domingo Teojomulco", "Santo Domingo Tepuxtepec", "Santo Domingo Tlatayápam", "Santo Domingo Tomaltepec", "Santo Domingo Tonalá", "Santo Domingo Tonaltepec", "Santo Domingo Xagacía", "Santo Domingo Yanhuitlán", "Santo Domingo Yodohino", "Santo Domingo Zanatepec", "Santo Tomás Jalieza", "Santo Tomás Mazaltepec", "Santo Tomás Ocotepec", "Santo Tomás Tamazulapan", "Santos Reyes Nopala", "Santos Reyes Pápalo", "Santos Reyes Tepejillo", "Santos Reyes Yucuná", "Silacayoápam", "Sitio de Xitlapehua", "Soledad Etla", "Tamazulápam del Espíritu Santo", "Tanetze de Zaragoza", "Taniche", "Tataltepec de Valdés", "Teococuilco de Marcos Pérez", "Teotitlán de Flores Magón", "Teotitlán del Valle", "Teotongo", "Tepelmeme Villa de Morelos", "Tlacolula de Matamoros", "Tlacotepec Plumas", "Tlalixtac de Cabrera", "Totontepec Villa de Morelos", "Trinidad Zaachila", "Unión Hidalgo", "Valerio Trujano", "Villa de Chilapa de Díaz", "Villa de Etla", "Villa de Santiago Chazumba", "Villa de Tamazulápam del Progreso", "Villa de Tututepec", "Villa de Zaachila", "Villa Díaz Ordaz", "Villa Hidalgo Yalálag", "Villa Sola de Vega", "Villa Talea de Castro", "Villa Tejúpam de la Unión", "Yaxe", "Yogana", "Yutanduchi de Guerrero", "Zapotitlán Lagunas", "Zapotitlán Palmas", "Zimatlán de Álvarez"],
  "PUEBLA": ["Acajete", "Acateno", "Acatlán", "Acatzingo", "Acteopan", "Ahuacatlán", "Ahuatlán", "Ahuazotepec", "Ahuehuetitla", "Ajalpan", "Albino Zertuche", "Aljojuca", "Altepexi", "Amixtlán", "Amozoc", "Aquixtla", "Atempan", "Atexcal", "Atlequizayan", "Atlixco", "Atoyatempan", "Atzala", "Atzitzihuacán", "Atzitzintla", "Axutla", "Ayotoxco de Guerrero", "Calpan", "Caltepec", "Camocuautla", "Cañada Morelos", "Caxhuacan", "Chalchicomula de Sesma", "Chapulco", "Chiautla", "Chiautzingo", "Chichiquila", "Chiconcuautla", "Chietla", "Chigmecatitlán", "Chignahuapan", "Chignautla", "Chila", "Chila de la Sal", "Chilchotla", "Chinantla", "Coatepec", "Coatzingo", "Cohetzala", "Cohuecan", "Coronango", "Coxcatlán", "Coyomeapan", "Coyotepec", "Cuapiaxtla de Madero", "Cuautempan", "Cuautinchán", "Cuautlancingo", "Cuayuca de Andrade", "Cuetzalan del Progreso", "Cuyoaco", "Domingo Arenas", "Eloxochitlán", "Epatlán", "Esperanza", "Francisco Z. Mena", "General Felipe Ángeles", "Guadalupe", "Guadalupe Victoria", "Hermenegildo Galeana", "Honey", "Huaquechula", "Huatlatlauca", "Huauchinango", "Huehuetla", "Huehuetlán el Chico", "Huehuetlán el Grande", "Huejotzingo", "Hueyapan", "Hueytamalco", "Hueytlalpan", "Huitzilan de Serdán", "Huitziltepec", "Ixcamilpa de Guerrero", "Ixcaquixtla", "Ixtacamaxtitlán", "Ixtepec", "Izúcar de Matamoros", "Jalpan", "Jolalpan", "Jonotla", "Jopala", "Juan C. Bonilla", "Juan Galindo", "Juan N. Méndez", "La Magdalena Tlatlauquitepec", "Lafragua", "Libres", "Los Reyes de Juárez", "Mazapiltepec de Juárez", "Mixtla", "Molcaxac", "Naupan", "Nauzontla", "Nealtican", "Nicolás Bravo", "Nopalucan", "Ocotepec", "Ocoyucan", "Olintla", "Oriental", "Pahuatlán", "Palmar de Bravo", "Pantepec", "Petlalcingo", "Piaxtla", "Puebla", "Quecholac", "Quimixtlán", "Rafael Lara Grajales", "San Andrés Cholula", "San Antonio Cañada", "San Diego la Mesa Tochimiltzingo", "San Felipe Teotlalcingo", "San Felipe Tepatlán", "San Gabriel Chilac", "San Gregorio Atzompa", "San Jerónimo Tecuanipan", "San Jerónimo Xayacatlán", "San José Chiapa", "San José Miahuatlán", "San Juan Atenco", "San Juan Atzompa", "San Martín Texmelucan", "San Martín Totoltepec", "San Matías Tlalancaleca", "San Miguel Ixitlán", "San Miguel Xoxtla", "San Nicolás Buenos Aires", "San Nicolás de los Ranchos", "San Pablo Anicano", "San Pedro Cholula", "San Pedro Yeloixtlahuaca", "San Salvador el Seco", "San Salvador el Verde", "San Salvador Huixcolotla", "San Sebastián Tlacotepec", "Santa Catarina Tlaltempan", "Santa Inés Ahuatempan", "Santa Isabel Cholula", "Santiago Miahuatlán", "Santo Tomás Hueyotlipan", "Soltepec", "Tecali de Herrera", "Tecamachalco", "Tecomatlán", "Tehuacán", "Tehuitzingo", "Tenampulco", "Teopantlán", "Teotlalco", "Tepanco de López", "Tepango de Rodríguez", "Tepatlaxco de Hidalgo", "Tepeaca", "Tepemaxalco", "Tepeojuma", "Tepetzintla", "Tepexco", "Tepexi de Rodríguez", "Tepeyahualco", "Tepeyahualco de Cuauhtémoc", "Tetela de Ocampo", "Teteles de Ávila Castillo", "Teziutlán", "Tianguismanalco", "Tilapa", "Tlachichuca", "Tlacotepec de Benito Juárez", "Tlacuilotepec", "Tlahuapan", "Tlaltenango", "Tlanepantla", "Tlaola", "Tlapacoya", "Tlapanalá", "Tlatlauquitepec", "Tlaxco", "Tochimilco", "Tochtepec", "Totoltepec de Guerrero", "Tulcingo", "Tuzamapan de Galeana", "Tzicatlacoyan", "Venustiano Carranza", "Vicente Guerrero", "Xayacatlán de Bravo", "Xicotepec", "Xicotlán", "Xiutetelco", "Xochiapulco", "Xochiltepec", "Xochitlán de Vicente Suárez", "Xochitlán Todos Santos", "Yaonáhuac", "Yehualtepec", "Zacapala", "Zacapoaxtla", "Zacatlán", "Zapotitlán", "Zapotitlán de Méndez", "Zaragoza", "Zautla", "Zihuateutla", "Zinacatepec", "Zongozotla", "Zoquiapan", "Zoquitlán"],
  "QUERÉTARO": ["Amealco de Bonfil", "Arroyo Seco", "Cadereyta de Montes", "Colón", "Corregidora", "El Marqués", "Ezequiel Montes", "Huimilpan", "Jalpan de Serra", "Landa de Matamoros", "Pedro Escobedo", "Peñamiller", "Pinal de Amoles", "Querétaro", "San Joaquín", "San Juan del Río", "Tequisquiapan", "Tolimán"],
  "QUINTANA ROO": ["Bacalar", "Benito Juárez", "Cozumel", "Felipe Carrillo Puerto", "Isla Mujeres", "José María Morelos", "Lázaro Cárdenas", "Othón P. Blanco", "Playa del Carmen", "Puerto Morelos", "Tulum"],
  "SAN LUIS POTOSÍ": ["Ahualulco del Sonido 13", "Alaquines", "Aquismón", "Armadillo de los Infante", "Axtla de Terrazas", "Cárdenas", "Catorce", "Cedral", "Cerritos", "Cerro de San Pedro", "Charcas", "Ciudad del Maíz", "Ciudad Fernández", "Ciudad Valles", "Coxcatlán", "Ebano", "El Naranjo", "Guadalcázar", "Huehuetlán", "Lagunillas", "Matehuala", "Matlapa", "Mexquitic de Carmona", "Moctezuma", "Rayón", "Rioverde", "Salinas", "San Antonio", "San Ciro de Acosta", "San Luis Potosí", "San Martín Chalchicuautla", "San Nicolás Tolentino", "San Vicente Tancuayalab", "Santa Catarina", "Santa María del Río", "Santo Domingo", "Soledad de Graciano Sánchez", "Tamasopo", "Tamazunchale", "Tampacán", "Tampamolón Corona", "Tamuín", "Tancanhuitz", "Tanlajás", "Tanquián de Escobedo", "Tierra Nueva", "Vanegas", "Venado", "Villa de Arista", "Villa de Arriaga", "Villa de Guadalupe", "Villa de la Paz", "Villa de Pozos", "Villa de Ramos", "Villa de Reyes", "Villa Hidalgo", "Villa Juárez", "Xilitla", "Zaragoza"],
  "SINALOA": ["Ahome", "Angostura", "Badiraguato", "Choix", "Concordia", "Cosalá", "Culiacán", "El Fuerte", "Eldorado", "Elota", "Escuinapa", "Guasave", "Juan José Ríos", "Mazatlán", "Mocorito", "Navolato", "Rosario", "Salvador Alvarado", "San Ignacio", "Sinaloa"],
  "SONORA": ["Aconchi", "Agua Prieta", "Álamos", "Altar", "Arivechi", "Arizpe", "Atil", "Bacadéhuachi", "Bacanora", "Bacerac", "Bacoachi", "Bácum", "Banámichi", "Baviácora", "Bavispe", "Benito Juárez", "Benjamín Hill", "Caborca", "Cajeme", "Cananea", "Carbó", "Cucurpe", "Cumpas", "Divisaderos", "Empalme", "Etchojoa", "Fronteras", "General Plutarco Elías Calles", "Granados", "Guaymas", "Hermosillo", "Huachinera", "Huásabas", "Huatabampo", "Huépac", "Imuris", "La Colorada", "Magdalena", "Mazatán", "Moctezuma", "Naco", "Nácori Chico", "Nacozari de García", "Navojoa", "Nogales", "Ónavas", "Opodepe", "Oquitoa", "Pitiquito", "Puerto Peñasco", "Quiriego", "Rayón", "Rosario", "Sahuaripa", "San Felipe de Jesús", "San Ignacio Río Muerto", "San Javier", "San Luis Río Colorado", "San Miguel de Horcasitas", "San Pedro de la Cueva", "Santa Ana", "Santa Cruz", "Sáric", "Soyopa", "Suaqui Grande", "Tepache", "Trincheras", "Tubutama", "Ures", "Villa Hidalgo", "Villa Pesqueira", "Yécora"],
  "TABASCO": ["Balancán", "Cárdenas", "Centla", "Centro", "Comalcalco", "Cunduacán", "Emiliano Zapata", "Huimanguillo", "Jalapa", "Jalpa de Méndez", "Jonuta", "Macuspana", "Nacajuca", "Paraíso", "Tacotalpa", "Teapa", "Tenosique"],
  "TAMAULIPAS": ["Abasolo", "Aldama", "Altamira", "Antiguo Morelos", "Burgos", "Bustamante", "Camargo", "Casas", "Ciudad Madero", "Cruillas", "El Mante", "Gómez Farías", "González", "Güémez", "Guerrero", "Gustavo Díaz Ordaz", "Hidalgo", "Jaumave", "Jiménez", "Llera", "Mainero", "Matamoros", "Méndez", "Mier", "Miguel Alemán", "Miquihuana", "Nuevo Laredo", "Nuevo Morelos", "Ocampo", "Padilla", "Palmillas", "Reynosa", "Río Bravo", "San Carlos", "San Fernando", "San Nicolás", "Soto la Marina", "Tampico", "Tula", "Valle Hermoso", "Victoria", "Villagrán", "Xicoténcatl"],
  "TLAXCALA": ["Acuamanala de Miguel Hidalgo", "Amaxac de Guerrero", "Apetatitlán de Antonio Carvajal", "Apizaco", "Atlangatepec", "Atltzayanca", "Benito Juárez", "Calpulalpan", "Chiautempan", "Contla de Juan Cuamatzi", "Cuapiaxtla", "Cuaxomulco", "El Carmen Tequexquitla", "Emiliano Zapata", "Españita", "Huamantla", "Hueyotlipan", "Ixtacuixtla de Mariano Matamoros", "Ixtenco", "La Magdalena Tlaltelulco", "Lázaro Cárdenas", "Mazatecochco de José María Morelos", "Muñoz de Domingo Arenas", "Nanacamilpa de Mariano Arista", "Natívitas", "Panotla", "Papalotla de Xicohténcatl", "San Damián Texóloc", "San Francisco Tetlanohcan", "San Jerónimo Zacualpan", "San José Teacalco", "San Juan Huactzinco", "San Lorenzo Axocomanitla", "San Lucas Tecopilco", "San Pablo del Monte", "Sanctórum de Lázaro Cárdenas", "Santa Ana Nopalucan", "Santa Apolonia Teacalco", "Santa Catarina Ayometla", "Santa Cruz Quilehtla", "Santa Cruz Tlaxcala", "Santa Isabel Xiloxoxtla", "Tenancingo", "Teolocholco", "Tepetitla de Lardizábal", "Tepeyanco", "Terrenate", "Tetla de la Solidaridad", "Tetlatlahuca", "Tlaxcala", "Tlaxco", "Tocatlán", "Totolac", "Tzompantepec", "Xaloztoc", "Xaltocan", "Xicohtzinco", "Yauhquemehcan", "Zacatelco", "Ziltlaltépec de Trinidad Sánchez Santos"],
  "VERACRUZ": ["Acajete", "Acatlán", "Acayucan", "Actopan", "Acula", "Acultzingo", "Agua Dulce", "Álamo Temapache", "Alpatláhuac", "Alto Lucero de Gutiérrez Barrios", "Altotonga", "Alvarado", "Amatitlán", "Amatlán de los Reyes", "Angel R. Cabada", "Apazapan", "Aquila", "Astacinga", "Atlahuilco", "Atoyac", "Atzacan", "Atzalan", "Ayahualulco", "Banderilla", "Benito Juárez", "Boca del Río", "Calcahualco", "Camarón de Tejeda", "Camerino Z. Mendoza", "Carlos A. Carrillo", "Carrillo Puerto", "Castillo de Teayo", "Catemaco", "Cazones de Herrera", "Cerro Azul", "Chacaltianguis", "Chalma", "Chiconamel", "Chiconquiaco", "Chicontepec", "Chinameca", "Chinampa de Gorostiza", "Chocamán", "Chontla", "Chumatlán", "Citlaltépetl", "Coacoatzintla", "Coahuitlán", "Coatepec", "Coatzacoalcos", "Coatzintla", "Coetzala", "Colipa", "Comapa", "Córdoba", "Cosamaloapan de Carpio", "Cosautlán de Carvajal", "Coscomatepec", "Cosoleacaque", "Cotaxtla", "Coxquihui", "Coyutla", "Cuichapa", "Cuitláhuac", "El Higo", "Emiliano Zapata", "Espinal", "Filomeno Mata", "Fortín", "Gutiérrez Zamora", "Hidalgotitlán", "Huatusco", "Huayacocotla", "Hueyapan de Ocampo", "Huiloapan de Cuauhtémoc", "Ignacio de la Llave", "Ilamatlán", "Isla", "Ixcatepec", "Ixhuacán de los Reyes", "Ixhuatlán de Madero", "Ixhuatlán del Café", "Ixhuatlán del Sureste", "Ixhuatlancillo", "Ixmatlahuacan", "Ixtaczoquitlán", "Jalacingo", "Jalcomulco", "Jáltipan", "Jamapa", "Jesús Carranza", "Jilotepec", "José Azueta", "Juan Rodríguez Clara", "Juchique de Ferrer", "La Antigua", "La Perla", "Landero y Coss", "Las Choapas", "Las Minas", "Las Vigas de Ramírez", "Lerdo de Tejada", "Los Reyes", "Magdalena", "Maltrata", "Manlio Fabio Altamirano", "Mariano Escobedo", "Martínez de la Torre", "Mecatlán", "Mecayapan", "Medellín de Bravo", "Miahuatlán", "Minatitlán", "Misantla", "Mixtla de Altamirano", "Moloacán", "Nanchital de Lázaro Cárdenas del Río", "Naolinco", "Naranjal", "Naranjos Amatlán", "Nautla", "Nogales", "Oluta", "Omealca", "Orizaba", "Otatitlán", "Oteapan", "Ozuluama de Mascareñas", "Pajapan", "Pánuco", "Papantla", "Paso de Ovejas", "Paso del Macho", "Perote", "Platón Sánchez", "Playa Vicente", "Poza Rica de Hidalgo", "Pueblo Viejo", "Puente Nacional", "Rafael Delgado", "Rafael Lucio", "Río Blanco", "Saltabarranca", "San Andrés Tenejapan", "San Andrés Tuxtla", "San Juan Evangelista", "San Rafael", "Santiago Sochiapan", "Santiago Tuxtla", "Sayula de Alemán", "Sochiapa", "Soconusco", "Soledad Atzompa", "Soledad de Doblado", "Soteapan", "Tamalín", "Tamiahua", "Tampico Alto", "Tancoco", "Tantima", "Tantoyuca", "Tatahuicapan de Juárez", "Tatatila", "Tecolutla", "Tehuipango", "Tempoal", "Tenampa", "Tenochtitlán", "Teocelo", "Tepatlaxco", "Tepetlán", "Tepetzintla", "Tequila", "Texcatepec", "Texhuacán", "Texistepec", "Tezonapa", "Tierra Blanca", "Tihuatlán", "Tlachichilco", "Tlacojalpan", "Tlacolulan", "Tlacotalpan", "Tlacotepec de Mejía", "Tlalixcoyan", "Tlalnelhuayocan", "Tlaltetela", "Tlapacoyan", "Tlaquilpa", "Tlilapan", "Tomatlán", "Tonayán", "Totutla", "Tres Valles", "Tuxpan", "Tuxtilla", "Ursulo Galván", "Uxpanapa", "Vega de Alatorre", "Veracruz", "Villa Aldama", "Xalapa", "Xico", "Xoxocotla", "Yanga", "Yecuatla", "Zacualpan", "Zaragoza", "Zentla", "Zongolica", "Zontecomatlán de López y Fuentes", "Zozocolco de Hidalgo"],
  "YUCATÁN": ["Abalá", "Acanceh", "Akil", "Baca", "Bokobá", "Buctzotz", "Cacalchén", "Calotmul", "Cansahcab", "Cantamayec", "Celestún", "Cenotillo", "Chacsinkín", "Chankom", "Chapab", "Chemax", "Chichimilá", "Chicxulub Pueblo", "Chikindzonot", "Chocholá", "Chumayel", "Conkal", "Cuncunul", "Cuzamá", "Dzan", "Dzemul", "Dzidzantún", "Dzilam de Bravo", "Dzilam González", "Dzitás", "Dzoncauich", "Espita", "Halachó", "Hocabá", "Hoctún", "Homún", "Huhí", "Hunucmá", "Ixil", "Izamal", "Kanasín", "Kantunil", "Kaua", "Kinchil", "Kopomá", "Mama", "Maní", "Maxcanú", "Mayapán", "Mérida", "Mocochá", "Motul", "Muna", "Muxupip", "Opichén", "Oxkutzcab", "Panabá", "Peto", "Progreso", "Quintana Roo", "Río Lagartos", "Sacalum", "Samahil", "San Felipe", "Sanahcat", "Santa Elena", "Seyé", "Sinanché", "Sotuta", "Sucilá", "Sudzal", "Suma", "Tahdziú", "Tahmek", "Teabo", "Tecoh", "Tekal de Venegas", "Tekantó", "Tekax", "Tekit", "Tekom", "Telchac Pueblo", "Telchac Puerto", "Temax", "Temozón", "Tepakán", "Tetiz", "Teya", "Ticul", "Timucuy", "Tinum", "Tixcacalcupul", "Tixkokob", "Tixméhuac", "Tixpéhual", "Tizimín", "Tunkás", "Tzucacab", "Uayma", "Ucú", "Umán", "Valladolid", "Xocchel", "Yaxcabá", "Yaxkukul", "Yobaín"],
  "ZACATECAS": ["Apozol", "Apulco", "Atolinga", "Benito Juárez", "Calera", "Cañitas de Felipe Pescador", "Chalchihuites", "Concepción del Oro", "Cuauhtémoc", "El Plateado de Joaquín Amaro", "El Salvador", "Fresnillo", "Genaro Codina", "General Enrique Estrada", "General Francisco R. Murguía", "General Pánfilo Natera", "Guadalupe", "Huanusco", "Jalpa", "Jerez", "Jiménez del Teul", "Juan Aldama", "Juchipila", "Loreto", "Luis Moya", "Mazapil", "Melchor Ocampo", "Mezquital del Oro", "Miguel Auza", "Momax", "Monte Escobedo", "Morelos", "Moyahua de Estrada", "Nochistlán de Mejía", "Noria de Ángeles", "Ojocaliente", "Pánuco", "Pinos", "Río Grande", "Sain Alto", "Santa María de la Paz", "Sombrerete", "Susticacán", "Tabasco", "Tepechitlán", "Tepetongo", "Teúl de González Ortega", "Tlaltenango de Sánchez Román", "Trancoso", "Trinidad García de la Cadena", "Valparaíso", "Vetagrande", "Villa de Cos", "Villa García", "Villa González Ortega", "Villa Hidalgo", "Villanueva", "Zacatecas"]
};

const MUNICIPIO_OTRO_SOCIO = '__OTRO_MUNICIPIO__';

const normalizarMunicipioSocio = (valor) => String(valor || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toUpperCase();

// El domicilio conserva el mismo campo de texto en la BD.
// Los registros anteriores y las direcciones extranjeras pueden seguir editándose.
const SelectorMunicipioSocio = ({ estado, valor, onChange, name, required = false, className }) => {
  const [otroSeleccionado, setOtroSeleccionado] = useState(false);
  const opciones = Object.prototype.hasOwnProperty.call(MUNICIPIOS_POR_ESTADO, estado)
    ? MUNICIPIOS_POR_ESTADO[estado]
    : [];
  const coincidencia = opciones.find((municipio) =>
    normalizarMunicipioSocio(municipio) === normalizarMunicipioSocio(valor)
  );
  const manual = otroSeleccionado || Boolean(valor && !coincidencia);
  const etiqueta = estado === 'CIUDAD DE MÉXICO' ? 'Alcaldía' : 'Municipio';

  // No forzar un catálogo mexicano para un domicilio de otro país.
  if (estado === 'EXTRANJERO' || (estado && !opciones.length)) {
    return (
      <input
        type="text"
        name={name}
        aria-label="Alcaldía o Municipio"
        placeholder="Alcaldía o Municipio *"
        value={valor || ''}
        onChange={(e) => onChange(e.target.value)}
        className={className}
        required={required}
      />
    );
  }

  return (
    <div className="min-w-0">
      <select
        name={manual ? undefined : name}
        aria-label="Alcaldía o Municipio"
        value={manual ? MUNICIPIO_OTRO_SOCIO : (coincidencia || '')}
        disabled={!estado && !manual}
        required={required && !manual}
        onChange={(e) => {
          const seleccion = e.target.value;
          const esOtro = seleccion === MUNICIPIO_OTRO_SOCIO;
          setOtroSeleccionado(esOtro);
          onChange(esOtro ? '' : seleccion);
        }}
        className={className + ' w-full disabled:bg-slate-100 disabled:cursor-not-allowed'}
      >
        <option value="">{estado ? 'Seleccione ' + etiqueta.toLowerCase() : 'Seleccione primero el estado'}</option>
        {opciones.map((municipio) => (
          <option key={municipio} value={municipio}>{municipio}</option>
        ))}
        <option value={MUNICIPIO_OTRO_SOCIO}>Otro</option>
      </select>
      {manual && (
        <input
          type="text"
          name={name}
          aria-label="Escriba la alcaldía o municipio"
          placeholder="Escriba la alcaldía o municipio"
          value={valor || ''}
          onChange={(e) => onChange(e.target.value)}
          className={className + ' mt-2 w-full'}
          required={required}
        />
      )}
    </div>
  );
};


const PARENTESCOS_FAMILIARES = [
  'PAPÁ',
  'MAMÁ',
  'HERMANO (A)',
  'TÍO (A)',
  'ABUELO (A)',
  'PRIMO (A)',
  'SOBRINO (A)',
  'CUÑADO (A)',
  'COMPADRE (A)',
];


const PARENTESCOS_TODA_LA_VIDA = new Set(['PAPÁ', 'MAMÁ', 'HERMANO (A)']);

// Age in completed calendar years and months. Parse YYYY-MM-DD as a
// civil date, not a UTC instant, to avoid losing a day in Mexico.
const calcularTiempoTodaLaVida = (fechaNacimiento, hoy = new Date()) => {
  if (!isYMD(fechaNacimiento) || !(hoy instanceof Date) || Number.isNaN(hoy.getTime())) return null;
  const [anio, mes, dia] = fechaNacimiento.split('-').map(Number);
  if (anio < 1 || mes < 1 || mes > 12 || dia < 1) return null;
  // setFullYear also handles years 1-99 without the Date constructor's 1900 offset.
  const nacimiento = new Date(0);
  nacimiento.setHours(0, 0, 0, 0);
  nacimiento.setFullYear(anio, mes - 1, dia);
  if (nacimiento.getFullYear() !== anio || nacimiento.getMonth() !== mes - 1 || nacimiento.getDate() !== dia) return null;
  const hoyLocal = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  if (nacimiento > hoyLocal) return null;
  let meses = (hoy.getFullYear() - anio) * 12 + hoy.getMonth() - (mes - 1);
  // For a birth on the last day of a long month, the last day of a
  // shorter month counts as the corresponding monthly anniversary.
  const ultimoDiaDelMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0).getDate();
  if (hoy.getDate() < Math.min(dia, ultimoDiaDelMes)) meses--;
  if (meses < 0) return null;
  return { anios: Math.floor(meses / 12), meses: meses % 12 };
};

const numeroOpcional = (valor) =>
  valor === '' || valor === null || valor === undefined ? null : Number(valor);

const PARENTESCOS_PERSONALES = [
  'VECINO (A)',
  'AMIGO (A)',
  'PATRÓN (A)',
];

const CAMPOS_DOMICILIO_REF = [
  'domicilio_calle','domicilio_numero','domicilio_edificio','domicilio_colonia',
  'domicilio_estado','domicilio_pais','domicilio_municipio','domicilio_cp',
  'domicilio_entre_calles','domicilio_referencias'
];
const CAMPOS_REFERENCIA = [
  'nombre','apellido_paterno','apellido_materno','telefono','parentesco',
  'tiempo_conocer_anios','tiempo_conocer_meses',...CAMPOS_DOMICILIO_REF,'direccion'
];
const normalizarReferencia = (row) => Object.fromEntries(
  CAMPOS_REFERENCIA.map(campo => [campo, String(row?.[campo] ?? '')])
);
const referenciaCambio = (datos, original) =>
  !original || CAMPOS_REFERENCIA.some(campo => String(datos?.[campo] ?? '') !== String(original?.[campo] ?? ''));
const tieneDesgloseRef = (r) =>
  ['domicilio_calle','domicilio_numero','domicilio_colonia','domicilio_estado','domicilio_municipio','domicilio_cp']
    .every(campo => Boolean(String(r?.[campo] ?? '').trim()));
const tieneDomicilioRef = (r) => Boolean(String(r?.direccion ?? '').trim()) || tieneDesgloseRef(r);
const direccionDeReferencia = (datos, original, armada) => {
  const texto = String(datos?.direccion ?? '').trim();
  const cambioDireccion = texto !== String(original?.direccion ?? '').trim();
  const cambioDesglose = CAMPOS_DOMICILIO_REF.some(campo =>
    String(datos?.[campo] ?? '') !== String(original?.[campo] ?? ''));
  // A legacy address is not erased just because detailed fields are absent.
  if (cambioDireccion && texto) return textoMayusculas(texto);
  if (texto && (!cambioDesglose || !tieneDesgloseRef(datos))) return texto;
  return textoMayusculas(armada || texto || original?.direccion || '');
};
const cambiosReferencia = (payload, datos, original) => {
  if (!original) return payload;
  const cambios = Object.fromEntries(Object.entries(payload).filter(([campo]) =>
    String(datos?.[campo] ?? '') !== String(original?.[campo] ?? '')));
  if (CAMPOS_DOMICILIO_REF.some(campo =>
    String(datos?.[campo] ?? '') !== String(original?.[campo] ?? ''))) {
    cambios.direccion = payload.direccion;
  }
  return cambios;
};

const FormularioReferencia = ({
  titulo,
  datos,
  setDatos,
  opcionesParentesco,
  fechaNacimientoSocio = null,
  esReferenciaFamiliar = false,
}) => {
  const mostrarTodaLaVida = esReferenciaFamiliar && PARENTESCOS_TODA_LA_VIDA.has(datos.parentesco);
  const tiempoTodaLaVida = mostrarTodaLaVida ? calcularTiempoTodaLaVida(fechaNacimientoSocio) : null;
  const aplicarTodaLaVida = () => {
    if (!tiempoTodaLaVida) return;
    setDatos(prev => ({
      ...prev,
      tiempo_conocer_anios: String(tiempoTodaLaVida.anios),
      tiempo_conocer_meses: String(tiempoTodaLaVida.meses),
    }));
  };
  const maxAnosReferencia = Math.max(120, tiempoTodaLaVida?.anios ?? 0, Number(datos.tiempo_conocer_anios) || 0);

  const actualizar = (campo, valor) => {
    setDatos((prev) => ({
      ...prev,
      [campo]: valor,
    }));
  };

  return (
    <>
      <div className="col-span-full border-t-2 border-blue-600 pt-6 mt-6">
        <h4 className="font-bold text-slate-900 text-lg">
          {titulo}
        </h4>
      </div>

      <input
        type="text"
        placeholder="Nombre *"
        value={datos.nombre}
        onChange={(e) =>
          actualizar('nombre', e.target.value)
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="text"
        placeholder="Apellido Paterno *"
        value={datos.apellido_paterno}
        onChange={(e) =>
          actualizar(
            'apellido_paterno',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="text"
        placeholder="Apellido Materno *"
        value={datos.apellido_materno}
        onChange={(e) =>
          actualizar(
            'apellido_materno',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="tel"
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder="Teléfono *"
        value={datos.telefono}
        onChange={(e) =>
          actualizar(
            'telefono',
            onlyDigitsMax(e.target.value, 15)
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <div>
        <label className="block text-sm font-medium text-slate-700 mb-1">
          Parentesco *
        </label>

        <select
          value={datos.parentesco}
          onChange={(e) =>
            actualizar(
              'parentesco',
              e.target.value
            )
          }
          className="w-full px-4 py-2 border border-slate-200 rounded-lg"
        >
          <option value="">
            Seleccione
          </option>

          {opcionesParentesco.map((opcion) => (
            <option
              key={opcion}
              value={opcion}
            >
              {opcion}
            </option>
          ))}
        </select>
      </div>


      <div className="col-span-full">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <label className="block text-sm font-semibold text-slate-700">
            Tiempo de conocerlo
          </label>
          {mostrarTodaLaVida && (
            <button type="button" onClick={aplicarTodaLaVida} disabled={!tiempoTodaLaVida}
              className="px-3 py-2 rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 text-sm font-semibold hover:bg-emerald-100 disabled:opacity-50 disabled:cursor-not-allowed">
              Toda la vida
            </button>
          )}
        </div>
        {mostrarTodaLaVida && (
          <p className="text-xs text-slate-500 mb-2">
            {tiempoTodaLaVida
              ? `Toda la vida equivale a la edad actual del socio: ${tiempoTodaLaVida.anios} años y ${tiempoTodaLaVida.meses} meses. Puedes ajustar ambos campos si corresponde.`
              : 'Captura una fecha de nacimiento válida del socio para usar Toda la vida. También puedes indicar los años y meses manualmente.'}
          </p>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

          <select
            value={datos.tiempo_conocer_anios}
            onChange={(e) =>
              actualizar(
                'tiempo_conocer_anios',
                e.target.value
              )
            }
            className="w-full px-4 py-2 border border-slate-200 rounded-lg"
          >
            <option value="">
              Años
            </option>

            {Array.from(
              { length: maxAnosReferencia + 1 },
              (_, i) => i
            ).map((numero) => (
              <option
                key={numero}
                value={numero}
              >
                {numero} años
              </option>
            ))}
          </select>

          <select
            value={datos.tiempo_conocer_meses}
            onChange={(e) =>
              actualizar(
                'tiempo_conocer_meses',
                e.target.value
              )
            }
            className="w-full px-4 py-2 border border-slate-200 rounded-lg"
          >
            <option value="">
              Meses
            </option>

            {Array.from(
              { length: 12 },
              (_, i) => i
            ).map((numero) => (
              <option
                key={numero}
                value={numero}
              >
                {numero} meses
              </option>
            ))}
          </select>

        </div>
      </div>


      <div className="col-span-full mt-2">
        <h5 className="font-semibold text-slate-800">
          Dirección completa
        </h5>
        {datos.direccion && !String(datos.domicilio_calle || '').trim() && (
          <label className="mt-2 block text-sm text-slate-700">
            Dirección previamente registrada
            <textarea value={datos.direccion} onChange={e => actualizar('direccion',e.target.value)}
              className="mt-1 w-full px-4 py-2 border border-slate-200 rounded-lg" rows={2} />
          </label>
        )}
      </div>


      <input
        type="text"
        placeholder="Calle *"
        value={datos.domicilio_calle}
        onChange={(e) =>
          actualizar(
            'domicilio_calle',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="text"
        placeholder="Número *"
        value={datos.domicilio_numero}
        onChange={(e) =>
          actualizar(
            'domicilio_numero',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="text"
        placeholder="Edificio"
        value={datos.domicilio_edificio}
        onChange={(e) =>
          actualizar(
            'domicilio_edificio',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="text"
        placeholder="Colonia *"
        value={datos.domicilio_colonia}
        onChange={(e) =>
          actualizar(
            'domicilio_colonia',
            e.target.value
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />


      <select
        value={datos.domicilio_estado}
        onChange={(e) => {
          const estado = e.target.value;

          setDatos((prev) => ({
            ...prev,
            domicilio_estado: estado,
            domicilio_municipio: estado === prev.domicilio_estado ? prev.domicilio_municipio : '',

            domicilio_pais:
              estado === 'EXTRANJERO'
                ? prev.domicilio_pais
                : '',
          }));
        }}
        className="px-4 py-2 border border-slate-200 rounded-lg"
      >
        <option value="">
          Estado *
        </option>

        {ESTADOS_MEXICO.map((estado) => (
          <option
            key={estado}
            value={estado}
          >
            {estado}
          </option>
        ))}

        <option value="EXTRANJERO">
          Extranjero
        </option>
      </select>


      {datos.domicilio_estado ===
        'EXTRANJERO' && (
        <input
          type="text"
          placeholder="País *"
          value={datos.domicilio_pais}
          onChange={(e) =>
            actualizar(
              'domicilio_pais',
              e.target.value
            )
          }
          className="px-4 py-2 border border-slate-200 rounded-lg"
        />
      )}


      <SelectorMunicipioSocio
        key={datos.domicilio_estado}
        estado={datos.domicilio_estado}
        valor={datos.domicilio_municipio}
        onChange={(valor) => actualizar('domicilio_municipio', valor)}
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />

      <input
        type="tel"
        inputMode="numeric"
        pattern="[0-9]*"
        placeholder="Código Postal *"
        value={datos.domicilio_cp}
        onChange={(e) =>
          actualizar(
            'domicilio_cp',
            onlyDigitsMax(e.target.value, 5)
          )
        }
        className="px-4 py-2 border border-slate-200 rounded-lg"
      />


      <input
        type="text"
        placeholder="Entre Calles *"
        value={datos.domicilio_entre_calles}
        onChange={(e) =>
          actualizar(
            'domicilio_entre_calles',
            e.target.value
          )
        }
        className="col-span-full px-4 py-2 border border-slate-200 rounded-lg"
      />


      <textarea
        placeholder="Referencias del domicilio *"
        value={datos.domicilio_referencias}
        onChange={(e) =>
          actualizar(
            'domicilio_referencias',
            e.target.value
          )
        }
        rows={3}
        className="col-span-full px-4 py-2 border border-slate-200 rounded-lg"
      />
    </>
  );
};

// Referido de la ficha: no inferir un "No" si un alta histórica no tiene registro.
function ReferidoFichaSocio({ idSocio }) {
  const [estado, setEstado] = useState({cargando:true, error:'', dato:null});
  useEffect(() => {
    let vigente = true;
    (async () => {
      try {
        const { data, error } = await supabase.from('socios_referidos')
          .select('fue_referido,nombre_referente').eq('id_socio',idSocio).maybeSingle();
        if (error) throw error;
        if (vigente) setEstado({cargando:false,error:'',dato:data});
      } catch (_) {
        if (vigente) setEstado({cargando:false,error:'No se pudo consultar el referido.',dato:null});
      }
    })();
    return () => { vigente=false; };
  }, [idSocio]);
  if (estado.cargando) return <p className="text-sm text-slate-500 mt-1">Consultando referido…</p>;
  if (estado.error) return <p className="text-sm text-red-700 mt-1" role="alert">{estado.error}</p>;
  if (!estado.dato) return <p className="text-sm text-slate-500 mt-1"><strong>REFERIDO:</strong> SIN REGISTRO</p>;
  if (!estado.dato.fue_referido) return <p className="text-sm font-semibold text-slate-700 mt-1">NO REFERIDO</p>;
  return <p className="text-sm text-slate-700 mt-1 break-words"><strong>REFERIDO POR:</strong> {estado.dato.nombre_referente}</p>;
}

// El recibo de nómina pertenece al préstamo, no al formulario de datos del socio.
const esFaltanteIngreso = dato => String(dato).startsWith('Comprobante de ingresos:') ||
  String(dato).startsWith('No se pudieron verificar los comprobantes de ingresos.');
const etiquetaFaltanteIngreso = c => 'Comprobante de ingresos: ' + c.tipo + ' · Préstamo #' +
  (c.numero_prestamo_socio ?? c.id_prestamo) + ' (ID ' + c.id_prestamo + ')';
const seleccionarPendientesIngreso = (filas,archivos,idPrestamo=null) => filas.filter(
  r => !r.adjunto && archivos[String(r.id_prestamo)] && (idPrestamo===null || String(r.id_prestamo)===String(idPrestamo))
);

// Solo se utiliza en esta ventana. Reutiliza el mismo selector, almacenamiento
// privado y RPC del expediente; el archivo se vincula al préstamo antes de
// refrescar la lista. Otros módulos conservan su componente original.
function InformacionPendienteSocio({ socio, isAdmin, puedeEditar, onCerrar, onEditar, onActualizado }) {
  const [filas,setFilas] = useState([]);
  const [archivos,setArchivos] = useState({});
  const [cargando,setCargando] = useState(!!isAdmin);
  const [ocupado,setOcupado] = useState(false);
  const [errorConsulta,setErrorConsulta] = useState('');
  const [errorGuardado,setErrorGuardado] = useState('');
  const [aviso,setAviso] = useState('');
  const bloqueado = useRef(false);
  const secuencia = useRef(0);
  const idSocio = socio.id_socio;
  const recargar = useCallback(async () => {
    if (!isAdmin) return;
    const solicitud = ++secuencia.current;
    setCargando(true); setErrorConsulta('');
    try {
      const pendientes = await listarComprobantesIngreso({idSocio,soloPendientes:true});
      if (solicitud!==secuencia.current) return;
      const propias = pendientes.filter(r=>String(r.id_socio)===String(idSocio) && !r.adjunto);
      setFilas(propias);
      const disponibles = new Set(propias.map(r=>String(r.id_prestamo)));
      setArchivos(prev=>Object.fromEntries(Object.entries(prev).filter(([id])=>disponibles.has(id))));
    } catch (err) {
      if (solicitud===secuencia.current) setErrorConsulta(err.message || 'No se pudieron consultar los comprobantes.');
    } finally {
      if (solicitud===secuencia.current) setCargando(false);
    }
  },[idSocio,isAdmin]);
  useEffect(() => {
    void recargar();
    return () => { secuencia.current++; };
  },[recargar]);

  const guardar = async (idPrestamo=null) => {
    if (!isAdmin || bloqueado.current || cargando || errorConsulta) return;
    const seleccionados = seleccionarPendientesIngreso(filas,archivos,idPrestamo);
    if (!seleccionados.length) return;
    bloqueado.current = true; setOcupado(true); setErrorGuardado(''); setAviso('');
    const guardados=[], fallos=[];
    try {
      // Confirmar cada archivo con su propia clave de préstamo y socio.
      // No recargar entre archivos, para no perder otras selecciones pendientes.
      for (const r of seleccionados) {
        const id = String(r.id_prestamo);
        try {
          await guardarComprobanteIngreso({file:archivos[id],idPrestamo:r.id_prestamo,idSocio});
          guardados.push(id);
        } catch (err) {
          fallos.push('Préstamo #' + (r.numero_prestamo_socio ?? r.id_prestamo) + ' (ID ' + r.id_prestamo + '): ' +
            (err.message || 'No se pudo adjuntar el comprobante.'));
        }
      }
      if (guardados.length) {
        const ids = new Set(guardados);
        setArchivos(prev=>Object.fromEntries(Object.entries(prev).filter(([id])=>!ids.has(id))));
        setFilas(prev=>prev.filter(r=>!ids.has(String(r.id_prestamo))));
        setAviso(guardados.length===1?'Comprobante adjuntado correctamente.':guardados.length+' comprobantes adjuntados correctamente.');
      }
      if (fallos.length) setErrorGuardado(fallos.join(' '));
      await recargar();
      // Actualizar la insignia y el filtro de socios, sin navegar al formulario.
      if (guardados.length && onActualizado) {
        try { await onActualizado(); }
        catch (_) { setAviso(prev=>prev+' No se pudo actualizar el listado de socios; vuelve a consultarlo.'); }
      }
    } finally { bloqueado.current=false; setOcupado(false); }
  };

  const datosFaltantes = (socio.informacion_faltante || []).filter(d=>!esFaltanteIngreso(d));
  const faltantesIngreso = isAdmin
    ? (cargando || errorConsulta ? (socio.informacion_faltante || []).filter(esFaltanteIngreso) : filas.map(etiquetaFaltanteIngreso))
    : (socio.informacion_faltante || []).filter(esFaltanteIngreso);
  const faltantes = [...datosFaltantes,...faltantesIngreso];
  const seleccionados = seleccionarPendientesIngreso(filas,archivos);
  const tieneArchivos = seleccionados.length>0;
  const hayPendientesIngreso = isAdmin && (filas.length>0 || cargando || !!errorConsulta || faltantesIngreso.length>0);
  const cerrar = () => { if (!bloqueado.current) onCerrar(); };
  const editar = () => { if (!bloqueado.current && !tieneArchivos) onEditar(); };
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-[9999]">
      <div role="dialog" aria-modal="true" aria-label="Información pendiente"
        className="bg-white rounded-2xl shadow-xl p-5 md:p-6 max-w-md w-full max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-600 flex items-center justify-center shrink-0">
              <svg className="w-7 h-7" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12.87 3.5a1 1 0 0 0-1.74 0L2.4 18.5A1 1 0 0 0 3.27 20h17.46a1 1 0 0 0 .87-1.5L12.87 3.5ZM12 8a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V9a1 1 0 0 1 1-1Zm0 9a1.25 1.25 0 1 1 0-2.5A1.25 1.25 0 0 1 12 17Z" />
              </svg>
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Información pendiente</h3>
              <p className="text-sm text-slate-600">{socio.nombre} {socio.apellido_paterno} {socio.apellido_materno}</p>
            </div>
          </div>
          <button type="button" onClick={cerrar} disabled={ocupado} className="text-slate-500 hover:text-slate-800 text-xl disabled:opacity-50">✕</button>
        </div>
        <p className="text-sm text-slate-600 mb-3">
          {cargando ? 'Consultando información pendiente…' : errorConsulta ? 'No se pudo verificar toda la información pendiente.' :
            faltantes.length ? 'Debe completar los siguientes datos:' : 'Ya no tiene información pendiente.'}
        </p>
        {faltantes.length>0 && <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
          <ul className="space-y-2">{faltantes.map((dato)=><li key={dato} className="flex items-start gap-2 text-sm text-slate-800">
            <span className="text-amber-500 font-bold">⚠</span><span>{dato}</span>
          </li>)}</ul>
        </div>}
        {isAdmin && (hayPendientesIngreso || aviso || errorGuardado) && <div className="mt-4 space-y-2">
          <p className="text-sm font-semibold text-slate-800">Comprobantes de ingresos pendientes</p>
          {cargando && <p className="text-xs text-slate-500">Consultando comprobantes...</p>}
          {errorConsulta && <p role="alert" className="text-xs text-red-700">{errorConsulta} <button type="button" onClick={recargar} disabled={ocupado} className="underline">Reintentar</button></p>}
          {aviso && <p role="status" className="text-xs text-emerald-700">{aviso}</p>}
          {errorGuardado && <p role="alert" className="text-xs text-red-700">{errorGuardado}</p>}
          {!cargando && !errorConsulta && filas.map(r=>{
            const id=String(r.id_prestamo);
            const archivo=archivos[id] || null;
            return <div key={id} className="rounded-xl p-3 border border-slate-200 bg-white space-y-2">
              <div className="flex flex-wrap justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-800">{r.tipo}</p>
                  <p className="text-xs text-slate-500">Préstamo #{r.numero_prestamo_socio ?? r.id_prestamo} · ID {r.id_prestamo}</p>
                </div>
                <span className="text-xs px-2 py-1 rounded-full font-medium self-start bg-amber-100 text-amber-800">Pendiente</span>
              </div>
              <SelectorComprobanteIngreso archivo={archivo} disabled={ocupado} onChange={file=>{
                setArchivos(prev=>({...prev,[id]:file})); setErrorGuardado('');
              }} />
              <button type="button" disabled={!archivo || ocupado} onClick={()=>guardar(r.id_prestamo)}
                className="px-3 py-2 text-sm font-medium bg-emerald-600 text-white rounded-lg disabled:opacity-50">
                {ocupado?'Guardando…':'Adjuntar comprobante'}
              </button>
            </div>;
          })}
          {!cargando && !errorConsulta && filas.length>0 &&
            <p className="text-xs text-slate-500">Selecciona el archivo y pulsa Adjuntar comprobante o Completar información para guardarlo en su préstamo.</p>}
        </div>}
        <div className="flex flex-wrap justify-end gap-3 mt-5">
          <button type="button" onClick={cerrar} disabled={ocupado} className="w-full md:w-auto px-4 py-2 bg-slate-200 text-slate-800 rounded-xl font-medium disabled:opacity-50">Cerrar</button>
          {puedeEditar && datosFaltantes.length>0 && <button type="button" onClick={editar} disabled={ocupado || tieneArchivos}
            className="w-full md:w-auto px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 disabled:opacity-50">
            {hayPendientesIngreso?'Completar datos del socio':'Completar información'}
          </button>}
          {isAdmin && hayPendientesIngreso && <button type="button" onClick={()=>guardar()} disabled={ocupado || cargando || !!errorConsulta || !tieneArchivos}
            className="w-full md:w-auto px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 disabled:opacity-50">
            {ocupado?'Guardando…':'Completar información'}
          </button>}
          {!isAdmin && puedeEditar && !datosFaltantes.length && faltantes.length>0 && <button type="button" onClick={editar}
            className="w-full md:w-auto px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700">Completar información</button>}
        </div>
      </div>
    </div>
  );
}

// Datos adicionales exclusivos del alta (no forman parte de la edición).
const altaSocioVacia = () => ({
  sugerido:null, modo:'automatico', manual:'', referido:'', nombreReferente:'',
  referenteSocio:'', cargando:true, error:''
});
const SociosModule = ({ currentUser }) => {
  const [sociosList, setSociosList] = useState([]);
  const [searchSocio, setSearchSocio] = useState('');
  const [filtroDocumentacion, setFiltroDocumentacion] = useState('todos');
const [socioConFaltantes, setSocioConFaltantes] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [showConfirmRegistro, setShowConfirmRegistro] = useState(false);
  const [altaDatos, setAltaDatos] = useState(altaSocioVacia);
  const altaConfirmada = useRef(null);
  const [editingSocio, setEditingSocio] = useState(null);
 const [newSocio, setNewSocio] = useState({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',

  tipo_documento_identidad: '',
  documento_identidad_path: '',

  estado_civil: '',
  nombre_pareja: '',
  dependientes_economicos: '',

  email: '',
  contrasena: '',
  telefono: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
  domicilio_estado: '',
domicilio_pais: '',
  domicilio_colonia: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  tiempo_domicilio_anios: '',
  tiempo_domicilio_meses: '',

  tipo_vivienda: '',
  vivienda_detalle: '',

  red_social: '',
  red_social_otro: '',
  red_social_url: '',

  // Se conservan por compatibilidad
  direccion: '',
  cp: '',

  estatus: 'activo',
  fecha_nacimiento: '',
});
  const [ahorroRetiro, setAhorroRetiro] = useState(false);
  const [aforeVinculado, setAforeVinculado] = useState(false);
  const [consultandoAfore, setConsultandoAfore] = useState(false);
  const [montoAfiliacion, setMontoAfiliacion] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [errorMonto, setErrorMonto] = useState('');
// ================= REFERENCIAS =================
// ================= REFERENCIA PERSONAL =================
const [referencia, setReferencia] = useState({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',
  telefono: '',

  parentesco: '',
  tiempo_conocer_anios: '',
  tiempo_conocer_meses: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
  domicilio_colonia: '',
  domicilio_estado: '',
  domicilio_pais: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  direccion: '',
});

const [referenciaId, setReferenciaId] = useState(null);
const referenciasOriginales = useRef({personal:null,familiar:null});
const cargandoEdicion = useRef(false);
const [modalAfore,setModalAfore] = useState(null);
const [estadoModalAfore,setEstadoModalAfore] = useState(null);
const [errorModalAfore,setErrorModalAfore] = useState('');
const [ocupadoModalAfore,setOcupadoModalAfore] = useState(false);


// ================= REFERENCIA FAMILIAR =================
const [referenciaFamiliar, setReferenciaFamiliar] = useState({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',
  telefono: '',

  parentesco: '',
  tiempo_conocer_anios: '',
  tiempo_conocer_meses: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
  domicilio_colonia: '',
  domicilio_estado: '',
  domicilio_pais: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  direccion: '',
});

// ================= BENEFICIARIO =================
const [beneficiario, setBeneficiario] = useState({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',
  telefono: '',
  direccion: ''
});

const [beneficiarioFoto, setBeneficiarioFoto] = useState(null);
const [beneficiarioDocumento, setBeneficiarioDocumento] = useState(null);

 // ================= REFERENCIAS BANCARIAS =================
const [referenciaBancaria, setReferenciaBancaria] = useState({
  entidad_bancaria: '',
  titular_cuenta: '',
  numero_cuenta: '',
  cuenta_clave: '',
  pais: 'México',
  banco_otro: ''
});

const [showBancoModal, setShowBancoModal] = useState(false);
const [bancoPersonalizado, setBancoPersonalizado] = useState({
  nombre: '',
  pais: ''
});

  // Modal eliminar
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [socioToDelete, setSocioToDelete] = useState(null);

  // Foto (drag & drop / input)
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [photoUploading, setPhotoUploading] = useState(false);
  const dropRef = useRef(null);
  const fileInputRef = useRef(null);
  const socioFormRef = useRef(null);

  // ================= DOCUMENTO IDENTIDAD =================
const [documentoIdentidadFile, setDocumentoIdentidadFile] = useState(null);
const [documentoIdentidadError, setDocumentoIdentidadError] = useState('');
const [documentoIdentidadUploading, setDocumentoIdentidadUploading] = useState(false);
const documentoIdentidadInputRef = useRef(null);

  // ================= CÁMARA DEL SOCIO =================
const [showCameraModal, setShowCameraModal] =
  useState(false);

const [cameraError, setCameraError] =
  useState('');

const [cameraFacingMode, setCameraFacingMode] =
  useState('user');

const [cameraStarting, setCameraStarting] =
  useState(false);

const videoRef = useRef(null);
const canvasRef = useRef(null);
const cameraStreamRef = useRef(null);

  // Ficha (modal de detalles)
  const [showFicha, setShowFicha] = useState(false);
  const [socioFicha, setSocioFicha] = useState(null);
  // ===== DATOS RELACIONADOS FICHA =====
const [refsFicha, setRefsFicha] = useState([]);
  const [refsFamiliaresFicha, setRefsFamiliaresFicha] = useState([]);
const [benefFicha, setBenefFicha] = useState([]);
const [bancoFicha, setBancoFicha] = useState([]);
  const [previewFile, setPreviewFile] = useState(null);
const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [permisosSocios, setPermisosSocios] = useState({
  puede_crear: false,
  puede_editar: false,
  puede_eliminar: false,
});

const isAdmin =
  currentUser?.rol === 'admin' ||
  currentUser?.role === 'admin' ||
  currentUser?.rol === 'administrador' ||
  currentUser?.role === 'administrador' ||
  currentUser?.rol === 'superadmin' ||
  currentUser?.role === 'superadmin';

const getCurrentUserId = () =>
  currentUser?.id_usuario || currentUser?.id || currentUser?.usuario_id || null;
const sociosFiltrados = sociosList.filter((socio) => {
  const texto = `
    ${socio.id_socio}
    ${socio.nombre || ''}
    ${socio.apellido_paterno || ''}
    ${socio.apellido_materno || ''}
  `.toLowerCase();

  const coincideBusqueda = texto.includes(searchSocio.toLowerCase());

  let coincideDocumentacion = true;

  if (filtroDocumentacion === 'incompletos') {
    coincideDocumentacion = !socio.documentacion_completa;
  }

  if (filtroDocumentacion === 'completos') {
    coincideDocumentacion = socio.documentacion_completa;
  }

  return coincideBusqueda && coincideDocumentacion;
});


  useEffect(() => {
    fetchSocios();
  }, []);

  useEffect(() => {
  return () => {
    detenerCamara();
  };
}, []);

  useEffect(() => {
  if (showCameraModal) {
    document.body.style.overflow =
      'hidden';
  } else {
    document.body.style.overflow = '';
  }

  return () => {
    document.body.style.overflow = '';
  };
}, [showCameraModal]);
  
  useEffect(() => {
  const resize = () => setIsMobile(window.innerWidth < 768);
  window.addEventListener('resize', resize);
  return () => window.removeEventListener('resize', resize);
}, []);
useEffect(() => {
  const cargarPermisosSocios = async () => {
    if (isAdmin) {
      setPermisosSocios({
        puede_crear: true,
        puede_editar: true,
        puede_eliminar: true,
      });
      return;
    }

    const idUsuario = getCurrentUserId();

    if (!idUsuario) return;

    try {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/permisos_modulos_fondo?id_usuario=eq.${idUsuario}&modulo=eq.socios&select=puede_crear,puede_editar,puede_eliminar`,
        {
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        }
      );

      if (!res.ok) return;

      const data = await res.json();

      if (data.length > 0) {
        setPermisosSocios({
          puede_crear: !!data[0].puede_crear,
          puede_editar: !!data[0].puede_editar,
          puede_eliminar: !!data[0].puede_eliminar,
        });
      }
    } catch (err) {
      console.error('Error cargando permisos socios:', err);
    }
  };

  cargarPermisosSocios();
}, [currentUser]);
 const fetchSocios = async (mostrarCarga = true) => {
  if (mostrarCarga) {
    setLoading(true);
  }

  setError(null);

  try {
    // ================= CARGAR SOCIOS =================
    const sociosRes = await fetch(
      `${SUPABASE_URL}/rest/v1/socios?select=*&order=id_socio.asc`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!sociosRes.ok) {
      const e = await sociosRes.json().catch(() => ({}));
      throw new Error(
        `Error al cargar socios: ${sociosRes.statusText} - ${
          e.message || 'Error desconocido'
        }`
      );
    }

    const sociosData = await sociosRes.json();

    // ================= CARGAR INFORMACIÓN RELACIONADA =================
    const [refsRes, beneficiariosRes, bancosRes] = await Promise.all([
      fetch(
        `${SUPABASE_URL}/rest/v1/refs_fondo?select=id_socio,nombre,telefono,direccion,domicilio_calle,domicilio_numero,domicilio_colonia,domicilio_estado,domicilio_municipio,domicilio_cp&order=id_referencia.asc`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        }
      ),

      fetch(
        `${SUPABASE_URL}/rest/v1/beneficiarios_fondo?select=id_socio,nombre,telefono,direccion,foto_url,documentos_url`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        }
      ),

      fetch(
        `${SUPABASE_URL}/rest/v1/referencias_bancarias?select=id_socio,entidad_bancaria,titular_cuenta,numero_cuenta,cuenta_clave`,
        {
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          },
        }
      ),
    ]);

    if (!refsRes.ok) throw new Error('No se pudieron consultar las referencias personales.');
    const refsData = await refsRes.json();
    const beneficiariosData = beneficiariosRes.ok
      ? await beneficiariosRes.json()
      : [];
    if (!bancosRes.ok) {
  const errorBanco = await bancosRes.text();

  console.error(
    'ERROR CARGANDO REFERENCIAS BANCARIAS:',
    errorBanco
  );

  throw new Error(
    `No se pudieron cargar las referencias bancarias: ${errorBanco}`
  );
}

const bancosData = await bancosRes.json();

    // Documentación de préstamo pendiente, sin consultar uno por uno ni truncar a 1000 filas.
    let comprobantesPendientes = [], consultaComprobantesIncierta = false;
    if (isAdmin) {
      try { comprobantesPendientes = await listarComprobantesIngreso({ soloPendientes: true }); }
      catch (_) { consultaComprobantesIncierta = true; }
    }
    const comprobantesMap = new Map();
    comprobantesPendientes.forEach(c => {
      const id = String(c.id_socio);
      if (!comprobantesMap.has(id)) comprobantesMap.set(id, []);
      comprobantesMap.get(id).push(c);
    });

    // Crear mapas para localizar rápidamente la información
    const referenciasMap = new Map();
    refsData.forEach((item) => {
      if (!referenciasMap.has(String(item.id_socio))) referenciasMap.set(String(item.id_socio), item);
    });

    const beneficiariosMap = new Map();
    beneficiariosData.forEach((item) => {
      beneficiariosMap.set(String(item.id_socio), item);
    });

    const bancosMap = new Map();
    bancosData.forEach((item) => {
      bancosMap.set(String(item.id_socio), item);
    });

    // ================= DETECTAR INFORMACIÓN FALTANTE =================
    const sociosConEstado = sociosData.map((socio) => {
      const idSocio = String(socio.id_socio);
      const faltantes = [];

      const referencia = referenciasMap.get(idSocio);

      if (!referencia) {
        faltantes.push('Referencia personal');
      } else {
       if (!String(referencia.nombre || '').trim()) {
  faltantes.push('Nombre de referencia personal');
}

if (!String(referencia.telefono || '').trim()) {
  faltantes.push('Teléfono de referencia personal');
}

if (!tieneDomicilioRef(referencia)) {
  faltantes.push('Dirección de referencia personal');
}
      }

      const beneficiario = beneficiariosMap.get(idSocio);

      if (!beneficiario) {
        faltantes.push('Beneficiario');
        faltantes.push('Foto del beneficiario');
        faltantes.push('Documento PDF del beneficiario');
      } else {
        if (!String(beneficiario.nombre || '').trim()) {
  faltantes.push('Nombre del beneficiario');
}

if (!String(beneficiario.telefono || '').trim()) {
  faltantes.push('Teléfono del beneficiario');
}

if (!String(beneficiario.direccion || '').trim()) {
  faltantes.push('Dirección del beneficiario');
}

if (!String(beneficiario.foto_url || '').trim()) {
  faltantes.push('Foto del beneficiario');
}

if (!String(beneficiario.documentos_url || '').trim()) {
  faltantes.push('Documento PDF del beneficiario');
}
      }

      const banco = bancosMap.get(idSocio);

      if (!banco) {
        faltantes.push('Referencia bancaria');
      } else {
       if (!String(banco.entidad_bancaria || '').trim()) {
  faltantes.push('Entidad bancaria');
}

if (!String(banco.titular_cuenta || '').trim()) {
  faltantes.push('Titular de la cuenta');
}

if (!String(banco.numero_cuenta || '').trim()) {
  faltantes.push('Número de cuenta');
}

if (!String(banco.cuenta_clave || '').trim()) {
  faltantes.push('Cuenta CLABE');
}
      }

      if (consultaComprobantesIncierta) faltantes.push('No se pudieron verificar los comprobantes de ingresos. Vuelve a consultar.');
      const pendientesIngreso = comprobantesMap.get(idSocio) || [];
      pendientesIngreso.forEach(c => {
        faltantes.push('Comprobante de ingresos: ' + c.tipo + ' · Préstamo #' + (c.numero_prestamo_socio ?? c.id_prestamo) + ' (ID ' + c.id_prestamo + ')');
      });
      return {
        ...socio,
        comprobantes_ingreso_pendientes: pendientesIngreso,
        documentacion_completa: faltantes.length === 0,
        informacion_faltante: faltantes,
      };
    });

    setSociosList(sociosConEstado);
    // Al adjuntar un comprobante desde la ventana de pendientes, actualizar
    // el mismo socio y el filtro sin requerir que cierre/reabra el módulo.
    setSocioConFaltantes(prev => prev ? sociosConEstado.find(item => String(item.id_socio) === String(prev.id_socio)) || prev : prev);
    setSocioFicha(prev => {
      if (!prev) return prev;
      const actual = sociosConEstado.find(item => String(item.id_socio) === String(prev.id_socio));
      return actual ? { ...prev, documentacion_completa: actual.documentacion_completa,
        informacion_faltante: actual.informacion_faltante, comprobantes_ingreso_pendientes: actual.comprobantes_ingreso_pendientes } : prev;
    });
  } catch (err) {
  console.error('ERROR CARGANDO SOCIOS:', err);
  setError(err.message);
} finally {
  if (mostrarCarga) {
    setLoading(false);
  }
}
};

  /** Validación rápida de foto */
  const validatePhoto = (file) => {
    if (!file) return '';
    const okTypes = ['image/jpeg', 'image/png'];
    if (!okTypes.includes(file.type)) return 'Formato inválido. Solo JPG o PNG.';
    const maxMB = 5;
    if (file.size > maxMB * 1024 * 1024) return `La imagen supera ${maxMB}MB.`;
    return '';
  };

const validateDocumentoIdentidad = (file) => {
  if (!file) return '';

  const tiposPermitidos = [
    'application/pdf',
    'image/jpeg',
    'image/png',
  ];

  if (!tiposPermitidos.includes(file.type)) {
    return 'Formato inválido. Solo PDF, JPG o PNG.';
  }

  const maxMB = 10;

  if (file.size > maxMB * 1024 * 1024) {
    return `El archivo supera ${maxMB} MB.`;
  }

  return '';
};

const handleDocumentoIdentidadChange = (e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  const validationError = validateDocumentoIdentidad(file);

  setDocumentoIdentidadError(validationError);

  if (validationError) {
    setDocumentoIdentidadFile(null);

    if (documentoIdentidadInputRef.current) {
      documentoIdentidadInputRef.current.value = '';
    }

    return;
  }

  setDocumentoIdentidadFile(file);
};
  
// ================= FUNCIONES DE CÁMARA =================

const detenerCamara = () => {
  if (cameraStreamRef.current) {
    cameraStreamRef.current
      .getTracks()
      .forEach((track) => track.stop());

    cameraStreamRef.current = null;
  }

  if (videoRef.current) {
    videoRef.current.srcObject = null;
  }
};

const iniciarCamara = async (
  facingMode = cameraFacingMode
) => {
  setCameraStarting(true);
  setCameraError('');

  try {
    if (
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error(
        'Este dispositivo o navegador no permite abrir la cámara directamente.'
      );
    }

    detenerCamara();

    const stream =
      await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: {
            ideal: facingMode,
          },
          width: {
            ideal: 1280,
          },
          height: {
            ideal: 960,
          },
        },
      });

    cameraStreamRef.current = stream;

    if (videoRef.current) {
      videoRef.current.srcObject = stream;

      await videoRef.current.play();
    }
  } catch (errorCamara) {
    console.error(
      'ERROR ACTIVANDO CÁMARA:',
      errorCamara
    );

    let mensaje =
      'No se pudo abrir la cámara.';

    if (
      errorCamara?.name ===
      'NotAllowedError'
    ) {
      mensaje =
        'El permiso de la cámara fue rechazado. Autorice el acceso desde el navegador.';
    } else if (
      errorCamara?.name ===
      'NotFoundError'
    ) {
      mensaje =
        'No se encontró ninguna cámara disponible.';
    } else if (
      errorCamara?.name ===
      'NotReadableError'
    ) {
      mensaje =
        'La cámara está siendo utilizada por otra aplicación.';
    } else if (
      errorCamara?.name ===
      'OverconstrainedError'
    ) {
      mensaje =
        'La cámara disponible no admite la configuración solicitada.';
    } else if (errorCamara?.message) {
      mensaje = errorCamara.message;
    }

    setCameraError(mensaje);
  } finally {
    setCameraStarting(false);
  }
};

const abrirCamara = () => {
  setCameraError('');
  setCameraFacingMode('user');
  setShowCameraModal(true);

  setTimeout(() => {
    iniciarCamara('user');
  }, 200);
};

const cerrarCamara = () => {
  detenerCamara();
  setShowCameraModal(false);
  setCameraError('');
  setCameraStarting(false);
};

const cambiarCamara = async () => {
  const nuevoModo =
    cameraFacingMode === 'user'
      ? 'environment'
      : 'user';

  setCameraFacingMode(nuevoModo);

  await iniciarCamara(nuevoModo);
};

const capturarFoto = () => {
  const video = videoRef.current;
  const canvas = canvasRef.current;

  if (!video || !canvas) {
    setCameraError(
      'No se pudo obtener la imagen de la cámara.'
    );
    return;
  }

  if (
    !video.videoWidth ||
    !video.videoHeight
  ) {
    setCameraError(
      'La cámara todavía está iniciando. Espere un momento e inténtelo nuevamente.'
    );
    return;
  }

  const maxWidth = 1280;

  const escala = Math.min(
    1,
    maxWidth / video.videoWidth
  );

  const width = Math.round(
    video.videoWidth * escala
  );

  const height = Math.round(
    video.videoHeight * escala
  );

  canvas.width = width;
  canvas.height = height;

  const context =
    canvas.getContext('2d');

  if (!context) {
    setCameraError(
      'No se pudo procesar la fotografía.'
    );
    return;
  }

  // Corregir la orientación de la cámara frontal
  if (cameraFacingMode === 'user') {
    context.translate(width, 0);
    context.scale(-1, 1);
  }

  context.drawImage(
    video,
    0,
    0,
    width,
    height
  );

  canvas.toBlob(
    (blob) => {
      if (!blob) {
        setCameraError(
          'No se pudo generar la fotografía.'
        );
        return;
      }

      const archivoFoto = new File(
        [blob],
        `foto_socio_${Date.now()}.jpg`,
        {
          type: 'image/jpeg',
        }
      );

      const errorValidacion =
        validatePhoto(archivoFoto);

      if (errorValidacion) {
        setCameraError(errorValidacion);
        return;
      }

      setPhotoFile(archivoFoto);

      setPhotoPreview(
        URL.createObjectURL(archivoFoto)
      );

      setPhotoError('');

      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      cerrarCamara();
    },
    'image/jpeg',
    0.85
  );
};
  
  const handleChooseFile = () => fileInputRef.current?.click();

  const handleFileChange = (e) => {
  const file = e.target.files?.[0];

  if (!file) return;

  const validationError = validatePhoto(file);

  setPhotoError(validationError);

  if (validationError) {
    setPhotoFile(null);

    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }

    return;
  }

  setPhotoFile(file);
  setPhotoPreview(URL.createObjectURL(file));
};

  const handleDragOver = (e) => {
    e.preventDefault();
    dropRef.current?.classList.add('ring-2', 'ring-emerald-500');
  };

  const handleDragLeave = () => {
    dropRef.current?.classList.remove('ring-2', 'ring-emerald-500');
  };

  const handleDrop = (e) => {
  e.preventDefault();

  dropRef.current?.classList.remove(
    'ring-2',
    'ring-emerald-500'
  );

  const file = e.dataTransfer.files?.[0];

  if (!file) return;

  const validationError = validatePhoto(file);

  setPhotoError(validationError);

  if (validationError) {
    setPhotoFile(null);
    return;
  }

  setPhotoFile(file);
  setPhotoPreview(URL.createObjectURL(file));
};

  /** Subida a Supabase Storage y retorna URL pública */
  const uploadPhotoToSupabase = async (socioId) => {
  if (!photoFile) return null;

  setPhotoUploading(true);

  try {
    const extension = photoFile.type === 'image/png' ? 'png' : 'jpg';
    // New uploads use a unique object path, not a reusable numeric ID.
    const path = `socio_${socioId}_${crypto.randomUUID()}.${extension}`;

    const uploadUrl =
      `${SUPABASE_URL}/storage/v1/object/fotos-socios/${encodeURIComponent(path)}`;

    const upRes = await fetch(uploadUrl, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': photoFile.type || 'image/jpeg',
        'x-upsert': 'false',
        'cache-control': '0',
      },
      body: photoFile,
    });

    if (!upRes.ok) {
      const errorText = await upRes.text();

      console.error('ERROR SUBIENDO FOTO DEL SOCIO:', errorText);

      throw new Error(
        `No se pudo subir la foto del socio: ${errorText}`
      );
    }

    return (
      `${SUPABASE_URL}/storage/v1/object/public/fotos-socios/` +
      `${encodeURIComponent(path)}?v=${Date.now()}`
    );
  } finally {
    setPhotoUploading(false);
  }
};
  
const uploadPhotoToAforeBucket = async (socioId) => {
  if (!photoFile) return null;

  const ext = photoFile.type === 'image/png' ? 'png' : 'jpg';
  const path = `afiliado_${socioId}.${ext}`;
  const uploadUrl = `${SUPABASE_URL}/storage/v1/object/Fotos-Afiliados/${encodeURIComponent(path)}?upsert=true`;

  const upRes = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      'apikey': SUPABASE_ANON_KEY,
      'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
      'Content-Type': photoFile.type,
      'x-upsert': 'true',
    },
    body: photoFile,
  });

  if (!upRes.ok) {
    const e = await upRes.json().catch(() => ({}));
    throw new Error(`Error subiendo foto a AFORE: ${e.message || upRes.statusText}`);
  }

  return `${SUPABASE_URL}/storage/v1/object/public/Fotos-Afiliados/${encodeURIComponent(path)}`;
};

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setNewSocio((prev) => ({ ...prev, [name]: value }));
  };

const uploadDocumentoIdentidad = async (socioId) => {
  if (!documentoIdentidadFile) {
    return newSocio.documento_identidad_path || null;
  }

  setDocumentoIdentidadUploading(true);

  try {
    const extension =
      documentoIdentidadFile.name
        ?.split('.')
        .pop()
        ?.toLowerCase() || 'pdf';

    const tipo = (
      newSocio.tipo_documento_identidad || 'documento'
    )
      .toLowerCase()
      .replace(/\s+/g, '_');

    const path =
      `socio_${socioId}/${tipo}_${Date.now()}.${extension}`;

    const { error: uploadError } = await supabase.storage
      .from('documentos-identidad-socios')
      .upload(
        path,
        documentoIdentidadFile,
        {
          contentType:
            documentoIdentidadFile.type ||
            'application/octet-stream',

          upsert: false,
        }
      );

    if (uploadError) {
      console.error(
        'ERROR SUBIENDO DOCUMENTO IDENTIDAD:',
        uploadError
      );

      throw new Error(
        `No se pudo subir el documento de identidad: ${uploadError.message}`
      );
    }

    return path;

  } finally {
    setDocumentoIdentidadUploading(false);
  }
};

// ================= CREAR USUARIO AUTOMÁTICO DEL SOCIO =================
const crearUsuarioSocio = async (socioId) => {
  return await legacyAdminUser({action:'sync_member', id_socio:socioId, password:newSocio.contrasena});
};

  const resetForm = () => {
  setAltaDatos(altaSocioVacia());
  altaConfirmada.current = null;
 referenciasOriginales.current = {personal:null,familiar:null};
 setReferenciaId(null);
 setNewSocio({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',

  tipo_documento_identidad: '',
  documento_identidad_path: '',

  estado_civil: '',
  nombre_pareja: '',
  dependientes_economicos: '',

  email: '',
  contrasena: '',
  telefono: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
   domicilio_estado: '',
domicilio_pais: '',
  domicilio_colonia: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  tiempo_domicilio_anios: '',
  tiempo_domicilio_meses: '',

  tipo_vivienda: '',
  vivienda_detalle: '',

  red_social: '',
  red_social_otro: '',
  red_social_url: '',

  direccion: '',
  cp: '',

  estatus: 'activo',
  fecha_nacimiento: '',
});


    
  // 🔹 Limpiar referencia personal
 setReferencia({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',
  telefono: '',

  parentesco: '',
  tiempo_conocer_anios: '',
  tiempo_conocer_meses: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
  domicilio_colonia: '',
  domicilio_estado: '',
  domicilio_pais: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  direccion: '',
});

setReferenciaFamiliar({
  nombre: '',
  apellido_paterno: '',
  apellido_materno: '',
  telefono: '',

  parentesco: '',
  tiempo_conocer_anios: '',
  tiempo_conocer_meses: '',

  domicilio_calle: '',
  domicilio_numero: '',
  domicilio_edificio: '',
  domicilio_colonia: '',
  domicilio_estado: '',
  domicilio_pais: '',
  domicilio_municipio: '',
  domicilio_cp: '',
  domicilio_entre_calles: '',
  domicilio_referencias: '',

  direccion: '',
});

  // 🔹 Limpiar beneficiario
  setBeneficiario({
    nombre: '',
    apellido_paterno: '',
    apellido_materno: '',
    telefono: '',
    direccion: ''
  });

  setBeneficiarioFoto(null);
  setBeneficiarioDocumento(null);

  // 🔹 Limpiar referencia bancaria
  setReferenciaBancaria({
    entidad_bancaria: '',
    banco_otro: '',
    titular_cuenta: '',
    numero_cuenta: '',
    cuenta_clave: '',
    pais: 'México'
  });

  // 🔹 Limpiar pago afiliación
  setMontoAfiliacion('');
  setErrorMonto('');

  // 🔹 Reset ahorro retiro
  setAhorroRetiro(false);
  setAforeVinculado(false);
  setConsultandoAfore(false);

  // 🔹 Reset foto socio
  setPhotoFile(null);
  setPhotoPreview('');
  setPhotoError('');
    if (fileInputRef.current) {
  fileInputRef.current.value = '';
}
setDocumentoIdentidadFile(null);
setDocumentoIdentidadError('');

if (documentoIdentidadInputRef.current) {
  documentoIdentidadInputRef.current.value = '';
}
  setEditingSocio(null);
  setShowForm(false);
};

 const abrirConfirmacionRegistro = () => {
  if (!editingSocio) {
    setAltaDatos(prev => ({...prev, sugerido:null, cargando:true, error:''}));
  }
  setShowConfirmRegistro(true);
 };

 // Consultar el número real sugerido sin consumir la secuencia ni dar de alta.
 useEffect(() => {
  if (!showConfirmRegistro || editingSocio) return;
  let cancelado = false;
  (async () => {
    try {
      const {data, error: consultaError} = await supabase.rpc('legacy_numero_socio_sugerido');
      if (consultaError) throw consultaError;
      const numero = Number(data);
      if (!Number.isSafeInteger(numero) || numero<1 || numero>=2147483647) {
        throw new Error('No se pudo confirmar un número de socio válido.');
      }
      if (!cancelado) setAltaDatos(prev => ({...prev, sugerido:numero, cargando:false, error:''}));
    } catch (err) {
      if (!cancelado) setAltaDatos(prev => ({...prev, cargando:false,
        error:err.message || 'No se pudo consultar el número de socio.'}));
    }
  })();
  return () => { cancelado = true; };
 }, [showConfirmRegistro, editingSocio]);

 const confirmarNuevaAlta = () => {
  if (saving || altaDatos.cargando || altaDatos.sugerido===null) return;
  const textoNumero = altaDatos.modo==='manual' ? altaDatos.manual.trim() : String(altaDatos.sugerido);
  const numero = Number(textoNumero);
  const nombreReferente = textoMayusculas(altaDatos.nombreReferente).replace(/\s+/g,' ');
  const fallar = mensaje => setAltaDatos(prev => ({...prev,error:mensaje}));
  if (!/^\d+$/.test(textoNumero) || !Number.isSafeInteger(numero) || numero<1 || numero>=2147483647) {
    fallar('Captura un número de socio entero y válido.'); return;
  }
  if (sociosList.some(s => Number(s.id_socio)===numero)) {
    fallar('Ese número de socio ya está ocupado. Selecciona otro.'); return;
  }
  if (!['si','no'].includes(altaDatos.referido)) {
    fallar('Indica si el nuevo socio fue referido.'); return;
  }
  if (altaDatos.referido==='si' && (!nombreReferente || nombreReferente.length>200 || !['si','no'].includes(altaDatos.referenteSocio))) {
    fallar('Captura el nombre completo y si quien lo refirió es socio.'); return;
  }
  altaConfirmada.current = {
    p_numero:numero,
    p_fue_referido:altaDatos.referido==='si',
    p_nombre_referente:altaDatos.referido==='si' ? nombreReferente : null,
    p_referente_es_socio:altaDatos.referido==='si' ? altaDatos.referenteSocio==='si' : null
  };
  setShowConfirmRegistro(false);
  try {
    // Conserva el submit y la validación nativa del formulario existente.
    socioFormRef.current?.requestSubmit();
  } finally {
    // No conservar la autorización si el navegador rechazó el formulario.
    altaConfirmada.current = null;
  }
 };

 const handleAddOrUpdateSocio = async (e) => {
  e.preventDefault();
  const datosAlta = altaConfirmada.current;
  // También protege el alta si el formulario se envía con Enter.
  if (!editingSocio && !datosAlta) {
    abrirConfirmacionRegistro();
    return;
  }

  setShowConfirmRegistro(false);
  setError(null);

  const required = [
  'nombre',
  'apellido_paterno',
  'apellido_materno',

  'tipo_documento_identidad',
  'estado_civil',
  'dependientes_economicos',

  'email',
  ...(!editingSocio ? ['contrasena'] : []),
  'telefono',

  'domicilio_calle',
  'domicilio_numero',
  'domicilio_colonia',
    'domicilio_estado',
  'domicilio_municipio',
  'domicilio_cp',
  'domicilio_entre_calles',
  'domicilio_referencias',

  'tiempo_domicilio_anios',
  'tiempo_domicilio_meses',

  'tipo_vivienda',
  'vivienda_detalle',

  'red_social',
];
  const missing = required.filter(
  (k) => !String(newSocio[k] ?? '').trim()
);

if ((newSocio.contrasena || '').length > 0 && newSocio.contrasena.length < 10) {
  setError('La contraseña debe contener al menos 10 caracteres.');
  return;
}
if (missing.length) {
  setError('Complete todos los campos obligatorios.');
  return;
}

const requierePareja =
  newSocio.estado_civil === 'CASADO' ||
  newSocio.estado_civil === 'UNION_LIBRE';
if (
  requierePareja &&
  !String(newSocio.nombre_pareja || '').trim()
) {
  setError(
    'Debe registrar el nombre de esposo(a), compañero(a) o pareja.'
  );
  return;
}

if (
  newSocio.red_social === 'OTRO' &&
  !String(newSocio.red_social_otro || '').trim()
) {
  setError('Debe escribir el nombre de la red social.');
  return;
}

if (
  newSocio.red_social !== 'NO' &&
  !String(newSocio.red_social_url || '').trim()
) {
  setError('Debe escribir la dirección de la red social.');
  return;
}
   
if (
  !editingSocio &&
  !documentoIdentidadFile
) {
  setError(
    'Debe cargar el archivo correspondiente al CURP, INE o Pasaporte.'
  );
  return;
}

if (
  editingSocio &&
  !documentoIdentidadFile &&
  !newSocio.documento_identidad_path
) {
  setError(
    'Debe cargar el archivo correspondiente al CURP, INE o Pasaporte.'
  );
  return;
}

  if (!editingSocio) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(String(montoAfiliacion).trim()) ||
        !Number.isFinite(Number(montoAfiliacion)) || Number(montoAfiliacion) <= 0) {
      setErrorMonto('Debe registrar un pago de afiliación válido y mayor a cero (máximo dos decimales).');
      return;
    } else {
      setErrorMonto('');
    }
  }

const direccionCompleta = [
  newSocio.domicilio_calle &&
    `CALLE ${newSocio.domicilio_calle}`,

  newSocio.domicilio_numero &&
    `NÚM. ${newSocio.domicilio_numero}`,

  newSocio.domicilio_edificio &&
    `EDIFICIO ${newSocio.domicilio_edificio}`,

  newSocio.domicilio_colonia &&
    `COL. ${newSocio.domicilio_colonia}`,
newSocio.domicilio_estado &&
  (
    newSocio.domicilio_estado === 'EXTRANJERO'
      ? newSocio.domicilio_pais
      : newSocio.domicilio_estado
  ),
  newSocio.domicilio_municipio,

  newSocio.domicilio_cp &&
    `C.P. ${newSocio.domicilio_cp}`,

  newSocio.domicilio_entre_calles &&
    `ENTRE CALLES: ${newSocio.domicilio_entre_calles}`,

  newSocio.domicilio_referencias &&
    `REFERENCIAS: ${newSocio.domicilio_referencias}`,
]
  .filter(Boolean)
  .join(', ');

   // ================= DIRECCIÓN REFERENCIA PERSONAL =================
const direccionReferenciaPersonal = [
  referencia.domicilio_calle &&
    `CALLE ${referencia.domicilio_calle}`,

  referencia.domicilio_numero &&
    `NÚM. ${referencia.domicilio_numero}`,

  referencia.domicilio_edificio &&
    `EDIFICIO ${referencia.domicilio_edificio}`,

  referencia.domicilio_colonia &&
    `COL. ${referencia.domicilio_colonia}`,

  referencia.domicilio_estado === 'EXTRANJERO'
    ? referencia.domicilio_pais
    : referencia.domicilio_estado,

  referencia.domicilio_municipio,

  referencia.domicilio_cp &&
    `C.P. ${referencia.domicilio_cp}`,

  referencia.domicilio_entre_calles &&
    `ENTRE CALLES: ${referencia.domicilio_entre_calles}`,

  referencia.domicilio_referencias &&
    `REFERENCIAS: ${referencia.domicilio_referencias}`,
]
  .filter(Boolean)
  .join(', ');


// ================= DIRECCIÓN REFERENCIA FAMILIAR =================
const direccionReferenciaFamiliar = [
  referenciaFamiliar.domicilio_calle &&
    `CALLE ${referenciaFamiliar.domicilio_calle}`,

  referenciaFamiliar.domicilio_numero &&
    `NÚM. ${referenciaFamiliar.domicilio_numero}`,

  referenciaFamiliar.domicilio_edificio &&
    `EDIFICIO ${referenciaFamiliar.domicilio_edificio}`,

  referenciaFamiliar.domicilio_colonia &&
    `COL. ${referenciaFamiliar.domicilio_colonia}`,

  referenciaFamiliar.domicilio_estado === 'EXTRANJERO'
    ? referenciaFamiliar.domicilio_pais
    : referenciaFamiliar.domicilio_estado,

  referenciaFamiliar.domicilio_municipio,

  referenciaFamiliar.domicilio_cp &&
    `C.P. ${referenciaFamiliar.domicilio_cp}`,

  referenciaFamiliar.domicilio_entre_calles &&
    `ENTRE CALLES: ${referenciaFamiliar.domicilio_entre_calles}`,

  referenciaFamiliar.domicilio_referencias &&
    `REFERENCIAS: ${referenciaFamiliar.domicilio_referencias}`,
]
  .filter(Boolean)
  .join(', ');
   
  setSaving(true);

  try {
    let socioId;
    let socio;

    // ================= SOCIO =================
    if (editingSocio) {
      const res = await fetch(
        `${SUPABASE_URL}/rest/v1/socios?id_socio=eq.${editingSocio.id_socio}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation',
          },
          body: JSON.stringify({
  ...newSocio,
  contrasena: "AUTH_MANAGED",

  nombre: textoMayusculas(newSocio.nombre),
  apellido_paterno: textoMayusculas(
    newSocio.apellido_paterno
  ),
  apellido_materno: textoMayusculas(
    newSocio.apellido_materno
  ),

  tipo_documento_identidad:
    newSocio.tipo_documento_identidad,

  estado_civil:
    newSocio.estado_civil,

  nombre_pareja:
    requierePareja
      ? textoMayusculas(newSocio.nombre_pareja)
      : null,

  dependientes_economicos:
    Number(newSocio.dependientes_economicos),

  email:
    correoMinusculas(newSocio.email),

  telefono:
    String(newSocio.telefono || '').trim(),

  domicilio_calle:
    textoMayusculas(newSocio.domicilio_calle),

  domicilio_numero:
    textoMayusculas(newSocio.domicilio_numero),

  domicilio_edificio:
    newSocio.domicilio_edificio
      ? textoMayusculas(newSocio.domicilio_edificio)
      : null,

  domicilio_colonia:
    textoMayusculas(newSocio.domicilio_colonia),
domicilio_estado:
  textoMayusculas(newSocio.domicilio_estado),

domicilio_pais:
  newSocio.domicilio_estado === 'EXTRANJERO'
    ? textoMayusculas(newSocio.domicilio_pais)
    : 'MÉXICO',
  domicilio_municipio:
    textoMayusculas(newSocio.domicilio_municipio),

  domicilio_cp:
    String(newSocio.domicilio_cp || '').trim(),

  domicilio_entre_calles:
    textoMayusculas(
      newSocio.domicilio_entre_calles
    ),

  domicilio_referencias:
    textoMayusculas(
      newSocio.domicilio_referencias
    ),

  tiempo_domicilio_anios:
    Number(newSocio.tiempo_domicilio_anios),

  tiempo_domicilio_meses:
    Number(newSocio.tiempo_domicilio_meses),

  tipo_vivienda:
    newSocio.tipo_vivienda,

  vivienda_detalle:
    textoMayusculas(newSocio.vivienda_detalle),

  red_social:
    newSocio.red_social,

  red_social_otro:
    newSocio.red_social === 'OTRO'
      ? textoMayusculas(newSocio.red_social_otro)
      : null,

 red_social_url:
  newSocio.red_social === 'NO'
    ? null
    : String(newSocio.red_social_url || '').trim(),

  // Compatibilidad con sistema anterior
  direccion:
    textoMayusculas(direccionCompleta),

  cp:
    String(newSocio.domicilio_cp || '').trim(),

  estatus:
    newSocio.estatus === 'activo',

  fecha_nacimiento:
    cleanDate(newSocio.fecha_nacimiento),
}),
        }
      );

      if (!res.ok) throw new Error('Error actualizando socio');

    const updated = await res.json();
socio = updated?.[0];

if (!socio) {
  throw new Error('Supabase no devolvió el socio actualizado.');
}

socioId = socio.id_socio;
  

    } else {
      // Esta RPC moderna comprueba la sesión y los permisos de admin en Supabase.
      // authenticatedFetch enruta las RPC heredadas hacia una lista cerrada de Netlify.
      const { data: inserted, error: altaError } = await supabase.rpc('legacy_alta_socio_con_referido', {
  ...datosAlta,
  p_monto: String(montoAfiliacion).trim(),
  p_socio: {
  ...newSocio,
  contrasena: "AUTH_MANAGED",

  nombre: textoMayusculas(newSocio.nombre),
  apellido_paterno: textoMayusculas(
    newSocio.apellido_paterno
  ),
  apellido_materno: textoMayusculas(
    newSocio.apellido_materno
  ),

  tipo_documento_identidad:
    newSocio.tipo_documento_identidad,

  estado_civil:
    newSocio.estado_civil,

  nombre_pareja:
    requierePareja
      ? textoMayusculas(newSocio.nombre_pareja)
      : null,

  dependientes_economicos:
    Number(newSocio.dependientes_economicos),

  email:
    correoMinusculas(newSocio.email),

  telefono:
    String(newSocio.telefono || '').trim(),

  domicilio_calle:
    textoMayusculas(newSocio.domicilio_calle),

  domicilio_numero:
    textoMayusculas(newSocio.domicilio_numero),

  domicilio_edificio:
    newSocio.domicilio_edificio
      ? textoMayusculas(newSocio.domicilio_edificio)
      : null,

  domicilio_colonia:
    textoMayusculas(newSocio.domicilio_colonia),
domicilio_estado:
  textoMayusculas(newSocio.domicilio_estado),

domicilio_pais:
  newSocio.domicilio_estado === 'EXTRANJERO'
    ? textoMayusculas(newSocio.domicilio_pais)
    : 'MÉXICO',
  domicilio_municipio:
    textoMayusculas(newSocio.domicilio_municipio),

  domicilio_cp:
    String(newSocio.domicilio_cp || '').trim(),

  domicilio_entre_calles:
    textoMayusculas(
      newSocio.domicilio_entre_calles
    ),

  domicilio_referencias:
    textoMayusculas(
      newSocio.domicilio_referencias
    ),

  tiempo_domicilio_anios:
    Number(newSocio.tiempo_domicilio_anios),

  tiempo_domicilio_meses:
    Number(newSocio.tiempo_domicilio_meses),

  tipo_vivienda:
    newSocio.tipo_vivienda,

  vivienda_detalle:
    textoMayusculas(newSocio.vivienda_detalle),

  red_social:
    newSocio.red_social,

  red_social_otro:
    newSocio.red_social === 'OTRO'
      ? textoMayusculas(newSocio.red_social_otro)
      : null,

  red_social_url:
  newSocio.red_social === 'NO'
    ? null
    : String(newSocio.red_social_url || '').trim(),

  // Compatibilidad con sistema anterior
  direccion:
    textoMayusculas(direccionCompleta),

  cp:
    String(newSocio.domicilio_cp || '').trim(),

  estatus:
    newSocio.estatus === 'activo',

  fecha_nacimiento:
    cleanDate(newSocio.fecha_nacimiento),
  },
      });
      if (altaError) {
        throw new Error(altaError.message || 'No se pudo registrar el socio y su pago de afiliación.');
      }

socio = inserted?.[0];

if (!socio) {
  throw new Error(
    'Supabase no devolvió el socio registrado.'
  );
}

socioId = socio.id_socio;
// Si falla el alta en Auth, reintentar como edición, no duplicar el socio.
setEditingSocio(socio);

// ================= CREAR USUARIO DEL SOCIO =================
}
await crearUsuarioSocio(socioId);
// ================= DOCUMENTO DE IDENTIDAD =================
if (
  documentoIdentidadFile ||
  newSocio.documento_identidad_path
) {
  const documentoPath =
    await uploadDocumentoIdentidad(socioId);

  if (documentoPath) {
    const updateDocumentoRes = await fetch(
      `${SUPABASE_URL}/rest/v1/socios?id_socio=eq.${socioId}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: 'return=representation',
        },

        body: JSON.stringify({
          tipo_documento_identidad:
            newSocio.tipo_documento_identidad,

          documento_identidad_path:
            documentoPath,
        }),
      }
    );

    if (!updateDocumentoRes.ok) {
      const errorText =
        await updateDocumentoRes.text();

      console.error(
        'ERROR GUARDANDO DOCUMENTO IDENTIDAD:',
        errorText
      );

      throw new Error(
        `El documento se cargó, pero no se pudo registrar: ${errorText}`
      );
    }

    socio = {
      ...socio,
      documento_identidad_path:
        documentoPath,
    };
  }
}
    
// ================= FOTO DEL SOCIO =================
if (photoFile) {
  const fotoUrl = await uploadPhotoToSupabase(socioId);

  if (!fotoUrl) {
    throw new Error('No se obtuvo la URL de la foto del socio.');
  }

  const updateFotoRes = await fetch(
    `${SUPABASE_URL}/rest/v1/socios?id_socio=eq.${socioId}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=representation',
      },
      body: JSON.stringify({
        foto_url: fotoUrl,
      }),
    }
  );

  if (!updateFotoRes.ok) {
    const errorText = await updateFotoRes.text();

    console.error(
      'ERROR GUARDANDO URL DE FOTO DEL SOCIO:',
      errorText
    );

    throw new Error(
      `La foto se subió, pero no se pudo guardar su URL: ${errorText}`
    );
  }

  socio = {
    ...socio,
    foto_url: fotoUrl,
  };
}
// ================= REFERENCIA PERSONAL =================
if (referencia.nombre.trim() !== '' && referenciaCambio(referencia,referenciasOriginales.current.personal)) {

  const checkRef = await fetch(
    `${SUPABASE_URL}/rest/v1/refs_fondo?id_socio=eq.${socioId}&select=*&order=id_referencia.asc`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    }
  );

  if (!checkRef.ok) {
    const errorText = await checkRef.text();
    throw new Error(
      `No se pudo consultar la referencia personal: ${errorText}`
    );
  }

  const existingRef = await checkRef.json();

  const payloadReferencia = {
    nombre: textoMayusculas(referencia.nombre),

    apellido_paterno:
      textoMayusculas(referencia.apellido_paterno),

    apellido_materno:
      textoMayusculas(referencia.apellido_materno),

    telefono:
      String(referencia.telefono || '').trim(),

    parentesco:
      referencia.parentesco,

    tiempo_conocer_anios:
      numeroOpcional(referencia.tiempo_conocer_anios),

    tiempo_conocer_meses:
      numeroOpcional(referencia.tiempo_conocer_meses),

    domicilio_calle:
      textoMayusculas(referencia.domicilio_calle),

    domicilio_numero:
      textoMayusculas(referencia.domicilio_numero),

    domicilio_edificio:
      referencia.domicilio_edificio
        ? textoMayusculas(referencia.domicilio_edificio)
        : null,

    domicilio_colonia:
      textoMayusculas(referencia.domicilio_colonia),

    domicilio_estado:
      textoMayusculas(referencia.domicilio_estado),

    domicilio_pais:
      referencia.domicilio_estado === 'EXTRANJERO'
        ? textoMayusculas(referencia.domicilio_pais)
        : 'MÉXICO',

    domicilio_municipio:
      textoMayusculas(referencia.domicilio_municipio),

    domicilio_cp:
      String(referencia.domicilio_cp || '').trim(),

    domicilio_entre_calles:
      textoMayusculas(referencia.domicilio_entre_calles),

    domicilio_referencias:
      textoMayusculas(referencia.domicilio_referencias),

    direccion:
      direccionDeReferencia(referencia,referenciasOriginales.current.personal,direccionReferenciaPersonal),
  };

  if (existingRef?.length > 0) {
    const original = referenciasOriginales.current.personal;
    const target = original ? existingRef.find(r => r.id_referencia === original.id_referencia) : existingRef[0];
    if (!target) throw new Error('La referencia personal cambió. Vuelve a abrir el socio antes de editarla.');
    const cambios = cambiosReferencia(payloadReferencia,referencia,original);
    const updateRef = await fetch(
      `${SUPABASE_URL}/rest/v1/refs_fondo?id_socio=eq.${socioId}&id_referencia=eq.${target.id_referencia}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify(cambios),
      }
    );

    if (!updateRef.ok) {
      const errorText = await updateRef.text();

      throw new Error(
        `No se pudo actualizar la referencia personal: ${errorText}`
      );
    }

  } else {

    const insertRef = await fetch(
      `${SUPABASE_URL}/rest/v1/refs_fondo`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify({
          id_socio: socioId,
          ...payloadReferencia,
        }),
      }
    );

    if (!insertRef.ok) {
      const errorText = await insertRef.text();

      throw new Error(
        `No se pudo registrar la referencia personal: ${errorText}`
      );
    }
  }
}


// ================= REFERENCIA FAMILIAR =================
if (referenciaFamiliar.nombre.trim() !== '' && referenciaCambio(referenciaFamiliar,referenciasOriginales.current.familiar)) {

  const checkFamiliar = await fetch(
    `${SUPABASE_URL}/rest/v1/refs_familiares_fondo?id_socio=eq.${socioId}&select=*&order=id_referencia_familiar.asc`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    }
  );

  if (!checkFamiliar.ok) {
    const errorText = await checkFamiliar.text();

    throw new Error(
      `No se pudo consultar la referencia familiar: ${errorText}`
    );
  }

  const familiarExistente =
    await checkFamiliar.json();

  const payloadFamiliar = {
    nombre:
      textoMayusculas(referenciaFamiliar.nombre),

    apellido_paterno:
      textoMayusculas(
        referenciaFamiliar.apellido_paterno
      ),

    apellido_materno:
      textoMayusculas(
        referenciaFamiliar.apellido_materno
      ),

    telefono:
      String(
        referenciaFamiliar.telefono || ''
      ).trim(),

    parentesco:
      referenciaFamiliar.parentesco,

    tiempo_conocer_anios:
      numeroOpcional(referenciaFamiliar.tiempo_conocer_anios),

    tiempo_conocer_meses:
      numeroOpcional(referenciaFamiliar.tiempo_conocer_meses),

    domicilio_calle:
      textoMayusculas(
        referenciaFamiliar.domicilio_calle
      ),

    domicilio_numero:
      textoMayusculas(
        referenciaFamiliar.domicilio_numero
      ),

    domicilio_edificio:
      referenciaFamiliar.domicilio_edificio
        ? textoMayusculas(
            referenciaFamiliar.domicilio_edificio
          )
        : null,

    domicilio_colonia:
      textoMayusculas(
        referenciaFamiliar.domicilio_colonia
      ),

    domicilio_estado:
      textoMayusculas(
        referenciaFamiliar.domicilio_estado
      ),

    domicilio_pais:
      referenciaFamiliar.domicilio_estado ===
      'EXTRANJERO'
        ? textoMayusculas(
            referenciaFamiliar.domicilio_pais
          )
        : 'MÉXICO',

    domicilio_municipio:
      textoMayusculas(
        referenciaFamiliar.domicilio_municipio
      ),

    domicilio_cp:
      String(
        referenciaFamiliar.domicilio_cp || ''
      ).trim(),

    domicilio_entre_calles:
      textoMayusculas(
        referenciaFamiliar.domicilio_entre_calles
      ),

    domicilio_referencias:
      textoMayusculas(
        referenciaFamiliar.domicilio_referencias
      ),

    direccion:
      direccionDeReferencia(referenciaFamiliar,referenciasOriginales.current.familiar,direccionReferenciaFamiliar),
  };

  if (familiarExistente?.length > 0) {
    const original = referenciasOriginales.current.familiar;
    const target = original ? familiarExistente.find(r => r.id_referencia_familiar === original.id_referencia_familiar) : familiarExistente[0];
    if (!target) throw new Error('La referencia familiar cambió. Vuelve a abrir el socio antes de editarla.');
    const cambios = cambiosReferencia(payloadFamiliar,referenciaFamiliar,original);
    const updateFamiliar = await fetch(
      `${SUPABASE_URL}/rest/v1/refs_familiares_fondo?id_socio=eq.${socioId}&id_referencia_familiar=eq.${target.id_referencia_familiar}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify(cambios),
      }
    );

    if (!updateFamiliar.ok) {
      const errorText =
        await updateFamiliar.text();

      throw new Error(
        `No se pudo actualizar la referencia familiar: ${errorText}`
      );
    }

  } else {

    const insertFamiliar = await fetch(
      `${SUPABASE_URL}/rest/v1/refs_familiares_fondo`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify({
          id_socio: socioId,
          ...payloadFamiliar,
        }),
      }
    );

    if (!insertFamiliar.ok) {
      const errorText =
        await insertFamiliar.text();

      throw new Error(
        `No se pudo registrar la referencia familiar: ${errorText}`
      );
    }
  }
}

   // ================= BENEFICIARIO =================
if (beneficiario.nombre.trim() !== '') {
  // Verificar si ya existe beneficiario para este socio
  const checkBen = await fetch(
    `${SUPABASE_URL}/rest/v1/beneficiarios_fondo?id_socio=eq.${socioId}&select=*`,
    {
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    }
  );

  if (!checkBen.ok) {
    const errorText = await checkBen.text();
    console.error('ERROR CONSULTANDO BENEFICIARIO:', errorText);
    throw new Error('No se pudo consultar el beneficiario.');
  }

  const existingBen = await checkBen.json();
  const beneficiarioExistente = existingBen?.[0] || null;

  // Mantener archivos anteriores si no se seleccionan nuevos
  let fotoUrl = beneficiarioExistente?.foto_url || null;
  let documentoUrl = beneficiarioExistente?.documentos_url || null;

  // ================= SUBIR FOTO BENEFICIARIO =================
  if (beneficiarioFoto) {
    const extensionFoto =
      beneficiarioFoto.name?.split('.').pop()?.toLowerCase() ||
      (beneficiarioFoto.type === 'image/png' ? 'png' : 'jpg');

    const pathFoto =
      `socio_${socioId}_beneficiario_foto_${Date.now()}.${extensionFoto}`;

    const uploadFotoRes = await fetch(
      `${SUPABASE_URL}/storage/v1/object/beneficiarios_fondo/${encodeURIComponent(pathFoto)}?upsert=true`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': beneficiarioFoto.type || 'image/jpeg',
          'x-upsert': 'true',
        },
        body: beneficiarioFoto,
      }
    );

    if (!uploadFotoRes.ok) {
      const errorText = await uploadFotoRes.text();
      console.error('ERROR SUBIENDO FOTO BENEFICIARIO:', errorText);
      throw new Error('No se pudo subir la foto del beneficiario.');
    }

    fotoUrl =
      `${SUPABASE_URL}/storage/v1/object/public/beneficiarios_fondo/${encodeURIComponent(pathFoto)}`;
  }

  // ================= SUBIR PDF BENEFICIARIO =================
  if (beneficiarioDocumento) {
    const extensionDocumento =
      beneficiarioDocumento.name?.split('.').pop()?.toLowerCase() || 'pdf';

    const pathDocumento =
      `socio_${socioId}_beneficiario_documento_${Date.now()}.${extensionDocumento}`;

    const uploadDocumentoRes = await fetch(
      `${SUPABASE_URL}/storage/v1/object/beneficiarios_fondo/${encodeURIComponent(pathDocumento)}?upsert=true`,
      {
        method: 'POST',
        headers: {
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          'Content-Type': beneficiarioDocumento.type || 'application/pdf',
          'x-upsert': 'true',
        },
        body: beneficiarioDocumento,
      }
    );

    if (!uploadDocumentoRes.ok) {
      const errorText = await uploadDocumentoRes.text();
      console.error('ERROR SUBIENDO PDF BENEFICIARIO:', errorText);
      throw new Error('No se pudo subir el documento del beneficiario.');
    }

    documentoUrl =
      `${SUPABASE_URL}/storage/v1/object/public/beneficiarios_fondo/${encodeURIComponent(pathDocumento)}`;
  }

  const beneficiarioPayload = {
  nombre: textoMayusculas(beneficiario.nombre),
  apellido_paterno: textoMayusculas(beneficiario.apellido_paterno),
  apellido_materno: textoMayusculas(beneficiario.apellido_materno),
  telefono: String(beneficiario.telefono || '').trim(),
  direccion: textoMayusculas(beneficiario.direccion),
  foto_url: fotoUrl,
  documentos_url: documentoUrl,
};

  // ================= ACTUALIZAR BENEFICIARIO =================
  if (beneficiarioExistente) {
    const updateBenRes = await fetch(
      `${SUPABASE_URL}/rest/v1/beneficiarios_fondo?id_beneficiario=eq.${beneficiarioExistente.id_beneficiario}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: 'return=representation',
        },
        body: JSON.stringify(beneficiarioPayload),
      }
    );

    if (!updateBenRes.ok) {
      const errorText = await updateBenRes.text();
      console.error('ERROR ACTUALIZANDO BENEFICIARIO:', errorText);
      throw new Error('No se pudo actualizar el beneficiario.');
    }
  } else {
    // ================= CREAR BENEFICIARIO =================
    const insertBenRes = await fetch(
      `${SUPABASE_URL}/rest/v1/beneficiarios_fondo`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: 'return=representation',
        },
        body: JSON.stringify({
          id_socio: socioId,
          ...beneficiarioPayload,
        }),
      }
    );

    if (!insertBenRes.ok) {
      const errorText = await insertBenRes.text();
      console.error('ERROR CREANDO BENEFICIARIO:', errorText);
      throw new Error('No se pudo registrar el beneficiario.');
    }
  }
}

  // ================= REFERENCIA BANCARIA =================
const entidadSeleccionada = String(
  referenciaBancaria.entidad_bancaria || ''
).trim();

if (entidadSeleccionada !== '') {
  const bancoFinal =
  entidadSeleccionada === 'OTRO'
    ? textoMayusculas(referenciaBancaria.banco_otro)
    : textoMayusculas(entidadSeleccionada);

  if (!bancoFinal) {
    throw new Error('Debe indicar el nombre de la entidad bancaria.');
  }

 const bancoPayload = {
  id_socio: Number(socioId),
  entidad_bancaria: bancoFinal,
  titular_cuenta: textoMayusculas(
    referenciaBancaria.titular_cuenta
  ),
  numero_cuenta: String(
    referenciaBancaria.numero_cuenta || ''
  ).trim(),
  cuenta_clave: String(
    referenciaBancaria.cuenta_clave || ''
  ).trim(),
  pais: textoMayusculas(
    referenciaBancaria.pais || 'México'
  ),
};



  const { data: bancoExistente, error: errorConsultaBanco } =
    await supabase
      .from('referencias_bancarias')
      .select('id_referencia_bancaria')
      .eq('id_socio', socioId)
      .maybeSingle();

  if (errorConsultaBanco) {
    console.error(
      'ERROR CONSULTANDO REFERENCIA BANCARIA:',
      errorConsultaBanco
    );

    throw new Error(
      `No se pudo consultar la referencia bancaria: ${
        errorConsultaBanco.message
      }`
    );
  }

  if (bancoExistente?.id_referencia_bancaria) {
    const { error: errorActualizarBanco } = await supabase
      .from('referencias_bancarias')
      .update({
        entidad_bancaria: bancoPayload.entidad_bancaria,
        titular_cuenta: bancoPayload.titular_cuenta,
        numero_cuenta: bancoPayload.numero_cuenta,
        cuenta_clave: bancoPayload.cuenta_clave,
        pais: bancoPayload.pais,
      })
      .eq(
        'id_referencia_bancaria',
        bancoExistente.id_referencia_bancaria
      );

    if (errorActualizarBanco) {
      console.error(
        'ERROR ACTUALIZANDO REFERENCIA BANCARIA:',
        errorActualizarBanco
      );

      throw new Error(
        `No se pudo actualizar la referencia bancaria: ${
          errorActualizarBanco.message
        }`
      );
    }
  } else {
    const { error: errorInsertarBanco } = await supabase
      .from('referencias_bancarias')
      .insert([bancoPayload]);

    if (errorInsertarBanco) {
      console.error(
        'ERROR INSERTANDO REFERENCIA BANCARIA:',
        errorInsertarBanco
      );

      throw new Error(
        `No se pudo registrar la referencia bancaria: ${
          errorInsertarBanco.message
        }`
      );
    }
  }
}

// Create AFORE only when the administrator explicitly selects yes.
if (ahorroRetiro) {
  await legacyAdminUser({action:'sync_afore',id_socio:socioId});
}
await fetchSocios(false);
resetForm();

 } catch (err) {
  console.error('ERROR GUARDANDO SOCIO:', err);
  setError(err.message);
  } finally {
    setSaving(false);
  }
};
const abrirAforeSocio = async (socio) => {
  if (ocupadoModalAfore || saving) return;
  setModalAfore(socio);
  setEstadoModalAfore(null);
  setErrorModalAfore('');
  setOcupadoModalAfore(true);
  try {
    const info = await legacyAdminUser({action:'afore_status',id_socio:socio.id_socio});
    setEstadoModalAfore(info);
  } catch (err) {
    setErrorModalAfore(err.message || 'No fue posible consultar la afiliación.');
  } finally {
    setOcupadoModalAfore(false);
  }
};
const activarAforeSocio = async () => {
  if (!modalAfore || ocupadoModalAfore || !estadoModalAfore || estadoModalAfore.linked) return;
  setOcupadoModalAfore(true);
  setErrorModalAfore('');
  try {
    const info = await legacyAdminUser({action:'sync_afore',id_socio:modalAfore.id_socio});
    if (!info?.linked || !info.id_afiliado) throw new Error('El servidor no confirmó la afiliación.');
    setEstadoModalAfore(info);
    if (editingSocio?.id_socio === modalAfore.id_socio) {
      setAforeVinculado(true);
      setAhorroRetiro(true);
    }
  } catch (err) {
    setErrorModalAfore(err.message || 'No se pudo activar el AFORE.');
  } finally {
    setOcupadoModalAfore(false);
  }
};

const handleEditClick = async (socio) => {
  if (cargandoEdicion.current || saving) return;
  cargandoEdicion.current = true;
  setShowForm(false);
  setError(null);
  referenciasOriginales.current = {personal:null,familiar:null};
  setReferencia(normalizarReferencia(null));
  setReferenciaFamiliar(normalizarReferencia(null));
  setBeneficiarioFoto(null);
  setBeneficiarioDocumento(null);
  setEditingSocio(socio);
  setAhorroRetiro(false);
  setAforeVinculado(false);
  setConsultandoAfore(true);
  try {
    const status = await legacyAdminUser({action:'afore_status',id_socio:socio.id_socio});
    setAhorroRetiro(status.linked === true);
    setAforeVinculado(status.linked === true);
  } catch (_) {
    // Do not infer an affiliation or modify it when the lookup fails.
    setError('No fue posible consultar la afiliación AFORE. Intenta abrir la edición de nuevo.');
  } finally {
    setConsultandoAfore(false);
  }

  setNewSocio({
  nombre:
    socio.nombre || '',

  apellido_paterno:
    socio.apellido_paterno || '',

  apellido_materno:
    socio.apellido_materno || '',

  tipo_documento_identidad:
    socio.tipo_documento_identidad || '',

  documento_identidad_path:
    socio.documento_identidad_path || '',

  estado_civil:
    socio.estado_civil || '',

  nombre_pareja:
    socio.nombre_pareja || '',

  dependientes_economicos:
    socio.dependientes_economicos ?? '',

  email:
    socio.email || '',

  contrasena: '',

  telefono:
    socio.telefono || '',

  domicilio_calle:
    socio.domicilio_calle || '',

  domicilio_numero:
    socio.domicilio_numero || '',

  domicilio_edificio:
    socio.domicilio_edificio || '',

  domicilio_colonia:
    socio.domicilio_colonia || '',
domicilio_estado:
  socio.domicilio_estado || '',

domicilio_pais:
  socio.domicilio_pais || '',
  domicilio_municipio:
    socio.domicilio_municipio || '',

  domicilio_cp:
    socio.domicilio_cp ||
    socio.cp ||
    '',

  domicilio_entre_calles:
    socio.domicilio_entre_calles || '',

  domicilio_referencias:
    socio.domicilio_referencias || '',

  tiempo_domicilio_anios:
    socio.tiempo_domicilio_anios ?? '',

  tiempo_domicilio_meses:
    socio.tiempo_domicilio_meses ?? '',

  tipo_vivienda:
    socio.tipo_vivienda || '',

  vivienda_detalle:
    socio.vivienda_detalle || '',

  red_social:
    socio.red_social || '',

  red_social_otro:
    socio.red_social_otro || '',

  red_social_url:
    socio.red_social_url || '',

  // Compatibilidad
  direccion:
    socio.direccion || '',

  cp:
    socio.cp || '',

  estatus:
    socio.estatus
      ? 'activo'
      : 'inactivo',

  fecha_nacimiento:
    toDateInput(socio.fecha_nacimiento),
});

  setPhotoFile(null);
  setPhotoPreview(socio.foto_url || '');
  setPhotoError('');
  setDocumentoIdentidadFile(null);
setDocumentoIdentidadError('');

if (documentoIdentidadInputRef.current) {
  documentoIdentidadInputRef.current.value = '';
}
  setMontoAfiliacion('');
  setErrorMonto('');

  try {
    const [refsResult,familiaresResult,beneficiariosResult,bancosResult] = await Promise.all([
      supabase.from('refs_fondo').select('*').eq('id_socio',socio.id_socio).order('id_referencia',{ascending:true}).limit(1),
      supabase.from('refs_familiares_fondo').select('*').eq('id_socio',socio.id_socio).order('id_referencia_familiar',{ascending:true}).limit(1),
      supabase.from('beneficiarios_fondo').select('*').eq('id_socio',socio.id_socio).limit(1),
      supabase.from('referencias_bancarias').select('*').eq('id_socio',socio.id_socio).limit(1)
    ]);
    for (const response of [refsResult,familiaresResult,beneficiariosResult,bancosResult]) {
      if (response.error) throw new Error('No se pudo cargar la información completa. No se guardará una edición con datos incompletos.');
    }
    const ref = refsResult.data?.[0] || null;
    const familiar = familiaresResult.data?.[0] || null;
    referenciasOriginales.current = {personal:ref,familiar};
    setReferencia(normalizarReferencia(ref));
    setReferenciaFamiliar(normalizarReferencia(familiar));
    setReferenciaId(ref?.id_referencia || null);
    const beneficiarios = beneficiariosResult.data;
    const bancos = bancosResult.data;

    const ben = beneficiarios?.[0];

    setBeneficiario({
      nombre: ben?.nombre || '',
      apellido_paterno: ben?.apellido_paterno || '',
      apellido_materno: ben?.apellido_materno || '',
      telefono: ben?.telefono || '',
      direccion: ben?.direccion || '',
    });

    const banco = bancos?.[0];

    setReferenciaBancaria({
  entidad_bancaria: banco?.entidad_bancaria || '',
  titular_cuenta: String(banco?.titular_cuenta || ''),
  numero_cuenta: String(banco?.numero_cuenta || ''),
  cuenta_clave: String(banco?.cuenta_clave || ''),
  pais: banco?.pais || 'México',
  banco_otro: '',
});
  } catch (err) {
    alert(err.message || 'No se pudo recuperar la información del socio. Intenta nuevamente.');
    setEditingSocio(null);
    return;
  } finally {
    cargandoEdicion.current = false;
  }

 setShowFicha(false);
setShowForm(true);

if (window.innerWidth >= 768) {
  setTimeout(() => {
    socioFormRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'start',
    });
  }, 150);
}
};

/** Ficha */
const openFicha = async (socio) => {

  setSocioFicha({ ...socio }); // importante: nuevo objeto
  setShowFicha(true);

  try {
    const { data: refs } = await supabase
      .from("refs_fondo")
      .select("*")
      .eq("id_socio", socio.id_socio);

    const { data: refsFamiliares } = await supabase
  .from("refs_familiares_fondo")
  .select("*")
  .eq("id_socio", socio.id_socio);

    const { data: benef } = await supabase
      .from("beneficiarios_fondo")
      .select("*")
      .eq("id_socio", socio.id_socio);

    const { data: bancos } = await supabase
      .from("referencias_bancarias")
      .select("*")
      .eq("id_socio", socio.id_socio);

    setRefsFicha(refs || []);
    setRefsFamiliaresFicha(refsFamiliares || []);
    setBenefFicha(benef || []);
    setBancoFicha(bancos || []);

  } catch (error) {
    console.error("ERROR OPEN FICHA:", error);
  }
};

 const closeFicha = () => {
  setShowFicha(false);
  setSocioFicha(null);
  setRefsFicha([]);
  setRefsFamiliaresFicha([]);
  setBenefFicha([]);
  setBancoFicha([]);
};

const abrirDocumentoIdentidadSocio = async (path) => {
  try {
    if (!path) {
      setError('Este socio no tiene documento cargado.');
      return;
    }

    const { data, error } = await supabase.storage
      .from('documentos-identidad-socios')
      .createSignedUrl(path, 300);

    if (error) {
      console.error('ERROR GENERANDO URL DOCUMENTO:', error);
      throw error;
    }

    if (!data?.signedUrl) {
      throw new Error('Supabase no devolvió una URL válida.');
    }

    const extension =
      path.split('.').pop()?.toLowerCase();

    const type =
      extension === 'pdf'
        ? 'pdf'
        : 'image';

    setPreviewFile({
      type,
      url: data.signedUrl,
    });

  } catch (err) {
    console.error(
      'ERROR ABRIENDO DOCUMENTO DEL SOCIO:',
      err
    );

    setError(
      `No se pudo abrir el documento del socio: ${
        err?.message || 'Error desconocido'
      }`
    );
  }
};
  
  return (
    <div className="p-3 md:p-6 space-y-6">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
  <div>
    <h2 className="text-2xl font-bold text-slate-900 mb-2">Gestión de Socios</h2>
  </div>

{(permisosSocios.puede_crear || showForm) && (
  <button
    onClick={() => {
      if (showForm) {
        resetForm();
      } else {
        if (cargandoEdicion.current) return;
        resetForm();
        setShowForm(true);
        setEditingSocio(null);
        setAhorroRetiro(false);
        setAforeVinculado(false);
        setConsultandoAfore(false);

        setNewSocio({
          nombre: '',
          apellido_paterno: '',
          apellido_materno: '',

          tipo_documento_identidad: '',
          documento_identidad_path: '',

          estado_civil: '',
          nombre_pareja: '',
          dependientes_economicos: '',

          email: '',
          contrasena: '',
          telefono: '',

          domicilio_calle: '',
          domicilio_numero: '',
          domicilio_edificio: '',
          domicilio_colonia: '',
          domicilio_estado: '',
domicilio_pais: '',
          domicilio_municipio: '',
          domicilio_cp: '',
          domicilio_entre_calles: '',
          domicilio_referencias: '',

          tiempo_domicilio_anios: '',
          tiempo_domicilio_meses: '',

          tipo_vivienda: '',
          vivienda_detalle: '',

          red_social: '',
          red_social_otro: '',
          red_social_url: '',

          direccion: '',
          cp: '',

          estatus: 'activo',
          fecha_nacimiento: '',
        });

        setDocumentoIdentidadFile(null);
        setDocumentoIdentidadError('');

        if (documentoIdentidadInputRef.current) {
          documentoIdentidadInputRef.current.value = '';
        }

        setPhotoFile(null);
        setPhotoPreview('');
        setPhotoError('');
      }
    }}
    className="w-full md:w-auto px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors font-medium"
  >
    {showForm ? 'Cancelar' : 'Nuevo Socio'}
  </button>
)}
</div>
    {/* Formulario */}
{showForm && (
  <>
    {/* Fondo oscuro solo al editar en móvil */}
    {editingSocio && (
      <div
        className="fixed inset-0 z-40 bg-black/50 md:hidden"
        onClick={resetForm}
      />
    )}

    <div
      className={`bg-white rounded-2xl shadow-lg border border-slate-200 p-4 md:p-6 mb-6 ${
        editingSocio
          ? 'fixed inset-3 z-50 max-h-[94vh] overflow-y-auto md:static md:max-h-none md:overflow-visible'
          : ''
      }`}
    >
      {/* Encabezado del modal móvil */}
      {editingSocio && (
        <div className="md:hidden sticky top-0 z-10 flex items-center justify-between bg-white border-b border-slate-200 -mx-4 px-4 pb-3 mb-4">
          <h3 className="text-lg font-semibold text-slate-900">
            Editar Socio
          </h3>

          <button
            type="button"
            onClick={resetForm}
            className="px-3 py-2 bg-slate-100 text-slate-700 rounded-lg font-medium"
          >
            Cerrar
          </button>
        </div>
      )}

      <h3
        className={`text-xl font-semibold text-slate-900 mb-4 ${
          editingSocio ? 'hidden md:block' : ''
        }`}
      >
        {editingSocio ? 'Editar Socio' : 'Registrar Nuevo Socio'}
      </h3>

          {error && (
            <div className="mb-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg">
              {error}
            </div>
          )}

       <form
  ref={socioFormRef}
  onSubmit={handleAddOrUpdateSocio}
 className="grid grid-cols-1 md:grid-cols-2 gap-4 scroll-mt-24"
>
            {editingSocio && (
              <div className="col-span-full">
                <label className="block text-sm font-medium text-slate-700 mb-1">ID Socio</label>
                <input
                  type="text"
                  value={editingSocio.id_socio}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg bg-slate-100"
                  disabled
                />
              </div>
            )}

            {/* Datos */}
            <input
              type="text"
              name="nombre"
              value={newSocio.nombre}
              onChange={handleInputChange}
              placeholder="Nombre *"
              className="px-4 py-2 border border-slate-200 rounded-lg"
              required
            />
            <input
              type="text"
              name="apellido_paterno"
              value={newSocio.apellido_paterno}
              onChange={handleInputChange}
              placeholder="Apellido Paterno *"
              className="px-4 py-2 border border-slate-200 rounded-lg"
              required
            />
            <input
              type="text"
              name="apellido_materno"
              value={newSocio.apellido_materno}
              onChange={handleInputChange}
              placeholder="Apellido Materno *"
              className="px-4 py-2 border border-slate-200 rounded-lg"
              required
            />
                    {/* Fecha de nacimiento */}
            <div className="col-span-full">
              <label className="block text-sm font-medium text-slate-700 mb-1">Fecha de nacimiento</label>
              <input
                type="date"
                name="fecha_nacimiento"
                value={newSocio.fecha_nacimiento}
                onChange={handleInputChange}
                className="w-full px-4 py-2 border border-slate-200 rounded-lg"
              />
              <p className="text-xs text-slate-500 mt-1">Opcional</p>
            </div>
              {/* ================= DOCUMENTO DE IDENTIDAD ================= */}

<div className="col-span-full border-t border-slate-200 pt-4 mt-2">
  <label className="block text-sm font-semibold text-slate-700 mb-2">
    CURP / INE / Pasaporte *
  </label>

  <select
    name="tipo_documento_identidad"
    value={newSocio.tipo_documento_identidad}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione documento
    </option>

    <option value="CURP">
      CURP
    </option>

    <option value="INE">
      INE
    </option>

    <option value="PASAPORTE">
      Pasaporte
    </option>
  </select>
</div>


<div className="col-span-full">
  <label className="block text-sm font-medium text-slate-700 mb-2">
    Cargar archivo *
  </label>

  <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">

    <button
      type="button"
      onClick={() =>
        documentoIdentidadInputRef.current?.click()
      }
      className="px-4 py-2 bg-slate-800 text-white rounded-xl hover:bg-slate-900 font-medium"
    >
      📎 Cargar archivo
    </button>

    <input
      ref={documentoIdentidadInputRef}
      type="file"
      accept="application/pdf,image/jpeg,image/png"
      onChange={handleDocumentoIdentidadChange}
      className="hidden"
    />

    <div className="text-sm text-slate-600">

      {documentoIdentidadFile ? (
        <span className="font-medium text-emerald-700">
          {documentoIdentidadFile.name}
        </span>
      ) : newSocio.documento_identidad_path ? (
        <span className="font-medium text-emerald-700">
          Documento actualmente cargado
        </span>
      ) : (
        <span>
          PDF, JPG o PNG. Máximo 10 MB.
        </span>
      )}

    </div>

  </div>

  {documentoIdentidadError && (
    <p className="text-sm text-red-600 mt-2">
      {documentoIdentidadError}
    </p>
  )}

  {documentoIdentidadUploading && (
    <p className="text-sm text-blue-600 mt-2">
      Subiendo documento...
    </p>
  )}
</div>  
  {/* ================= ESTADO CIVIL ================= */}

<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Estado Civil *
  </label>

  <select
    name="estado_civil"
    value={newSocio.estado_civil}
    onChange={(e) => {
      const value = e.target.value;

      setNewSocio((prev) => ({
        ...prev,
        estado_civil: value,

        nombre_pareja:
          value === 'CASADO' ||
          value === 'UNION_LIBRE'
            ? prev.nombre_pareja
            : '',
      }));
    }}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione estado civil
    </option>

    <option value="SOLTERO">
      Soltero (a)
    </option>

    <option value="CASADO">
      Casado (a)
    </option>

    <option value="VIUDO">
      Viudo (a)
    </option>

    <option value="DIVORCIADO">
      Divorciado (a)
    </option>

    <option value="UNION_LIBRE">
      Unión Libre
    </option>
  </select>
</div>
      {(
  newSocio.estado_civil === 'CASADO' ||
  newSocio.estado_civil === 'UNION_LIBRE'
) && (
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-1">
      Nombre esposo(a), compañero(a), pareja(a) *
    </label>

    <input
      type="text"
      name="nombre_pareja"
      value={newSocio.nombre_pareja}
      onChange={handleInputChange}
      placeholder="Nombre completo"
      className="w-full px-4 py-2 border border-slate-200 rounded-lg"
      required
    />
  </div>
)}
  <div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Dependientes económicos *
  </label>

  <select
    name="dependientes_economicos"
    value={newSocio.dependientes_economicos}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione
    </option>

    {Array.from(
      { length: 11 },
      (_, i) => i
    ).map((numero) => (
      <option
        key={numero}
        value={numero}
      >
        {numero === 0 ? "0 (Sin dependientes)" : numero}
      </option>
    ))}
  </select>
</div>
            <input
              type="email"
              name="email"
              value={newSocio.email}
              onChange={handleInputChange}
              placeholder="Correo electrónico *"
              className="px-4 py-2 border border-slate-200 rounded-lg"
              required
            />
            <input
              type="password"
              name="contrasena"
              value={newSocio.contrasena}
              onChange={handleInputChange}
             placeholder={editingSocio ? "Nueva contraseña (opcional)" : "Contraseña de acceso (mínimo 10 caracteres)"}
              autoComplete="new-password"
              minLength={10}
              className="px-4 py-2 border border-slate-200 rounded-lg"
              required={!editingSocio}
            />
           <input
  type="tel"
  inputMode="numeric"
  pattern="[0-9]*"
  name="telefono"
  value={newSocio.telefono}
  onChange={(e) =>
    setNewSocio((prev) => ({ ...prev, telefono: onlyDigitsMax(e.target.value, 15) }))
  }
  placeholder="Teléfono *"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  required
/>
{/* ================= FOTO DEL SOCIO ================= */}
<div className="col-span-full">
  <label className="block text-sm font-semibold text-slate-700 mb-2">
    Foto del socio
  </label>

  <div
    ref={dropRef}
    onDragOver={handleDragOver}
    onDragLeave={handleDragLeave}
    onDrop={handleDrop}
    className="
      w-full
      border-2
      border-dashed
      border-slate-300
      rounded-2xl
      bg-slate-50
      p-5
      flex
      flex-col
      md:flex-row
      items-center
      gap-5
    "
  >
    <div className="shrink-0">
      <ProtectedImage
        src={photoPreview || avatarFallback(newSocio)}
        alt="Vista previa del socio"
        className="
          w-24
          h-24
          rounded-full
          object-cover
          border-4
          border-white
          shadow
        "
      />
    </div>

    <div className="flex-1 w-full text-center md:text-left">
      <p className="font-semibold text-slate-800">
        {photoFile
          ? photoFile.name
          : photoPreview
            ? 'Foto actual del socio'
            : 'No se ha seleccionado ninguna foto'}
      </p>

      <p className="text-sm text-slate-500 mt-1">
        Formatos permitidos: JPG y PNG. Tamaño máximo: 5 MB.
      </p>

      <p className="hidden md:block text-sm text-slate-500 mt-1">
        También puedes arrastrar una imagen a esta área.
      </p>

      <div className="mt-4 flex flex-col sm:flex-row gap-2 justify-center md:justify-start">
        <button
  type="button"
  onClick={abrirCamara}
  disabled={
    photoUploading ||
    saving
  }
  className="
    w-full
    sm:w-auto
    px-4
    py-2.5
    bg-blue-600
    text-white
    rounded-xl
    hover:bg-blue-700
    disabled:opacity-50
    font-medium
  "
>
  📷 Tomar foto
</button>
        <button
          type="button"
          onClick={handleChooseFile}
          disabled={photoUploading || saving}
          className="
            w-full
            sm:w-auto
            px-4
            py-2.5
            bg-slate-800
            text-white
            rounded-xl
            hover:bg-slate-900
            disabled:opacity-50
            font-medium
          "
        >
          {photoPreview ? 'Cambiar foto' : 'Seleccionar foto'}
        </button>

        {photoFile && (
          <button
            type="button"
            onClick={() => {
              setPhotoFile(null);

              setPhotoPreview(
                editingSocio?.foto_url || ''
              );

              setPhotoError('');

              if (fileInputRef.current) {
                fileInputRef.current.value = '';
              }
            }}
            className="
              w-full
              sm:w-auto
              px-4
              py-2.5
              bg-slate-200
              text-slate-700
              rounded-xl
              hover:bg-slate-300
              font-medium
            "
          >
            Cancelar selección
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png"
        className="hidden"
        onChange={handleFileChange}
      />

      {photoError && (
        <p className="mt-3 text-sm font-medium text-red-600">
          {photoError}
        </p>
      )}

      {photoUploading && (
        <p className="mt-3 text-sm font-medium text-blue-600">
          Subiendo foto del socio...
        </p>
      )}
    </div>
  </div>
</div>
{/* ================= DOMICILIO ================= */}

<div className="col-span-full border-t-2 border-emerald-600 pt-6 mt-4">
  <h4 className="text-lg font-semibold text-slate-800">
    Dirección completa donde vive
  </h4>

  <p className="text-sm text-slate-500 mt-1">
    Todos los campos son obligatorios excepto Edificio.
  </p>
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Calle *
  </label>

  <input
    type="text"
    name="domicilio_calle"
    value={newSocio.domicilio_calle}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Número *
  </label>

  <input
    type="text"
    name="domicilio_numero"
    value={newSocio.domicilio_numero}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Edificio
  </label>

  <input
    type="text"
    name="domicilio_edificio"
    value={newSocio.domicilio_edificio}
    onChange={handleInputChange}
    placeholder="Opcional"
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
  />
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Colonia *
  </label>

  <input
    type="text"
    name="domicilio_colonia"
    value={newSocio.domicilio_colonia}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>

{/* ================= ESTADO / PAÍS ================= */}

<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Estado *
  </label>

  <select
    name="domicilio_estado"
    value={newSocio.domicilio_estado}
    onChange={(e) => {
      const value = e.target.value;

      setNewSocio((prev) => ({
        ...prev,
        domicilio_estado: value,
        domicilio_municipio: value === prev.domicilio_estado ? prev.domicilio_municipio : '',

        // Si deja de ser extranjero, limpiamos el país
        domicilio_pais:
          value === 'EXTRANJERO'
            ? prev.domicilio_pais
            : '',
      }));
    }}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione estado
    </option>

    <option value="AGUASCALIENTES">Aguascalientes</option>
    <option value="BAJA CALIFORNIA">Baja California</option>
    <option value="BAJA CALIFORNIA SUR">Baja California Sur</option>
    <option value="CAMPECHE">Campeche</option>
    <option value="CHIAPAS">Chiapas</option>
    <option value="CHIHUAHUA">Chihuahua</option>
    <option value="CIUDAD DE MÉXICO">Ciudad de México</option>
    <option value="COAHUILA">Coahuila</option>
    <option value="COLIMA">Colima</option>
    <option value="DURANGO">Durango</option>
    <option value="ESTADO DE MÉXICO">Estado de México</option>
    <option value="GUANAJUATO">Guanajuato</option>
    <option value="GUERRERO">Guerrero</option>
    <option value="HIDALGO">Hidalgo</option>
    <option value="JALISCO">Jalisco</option>
    <option value="MICHOACÁN">Michoacán</option>
    <option value="MORELOS">Morelos</option>
    <option value="NAYARIT">Nayarit</option>
    <option value="NUEVO LEÓN">Nuevo León</option>
    <option value="OAXACA">Oaxaca</option>
    <option value="PUEBLA">Puebla</option>
    <option value="QUERÉTARO">Querétaro</option>
    <option value="QUINTANA ROO">Quintana Roo</option>
    <option value="SAN LUIS POTOSÍ">San Luis Potosí</option>
    <option value="SINALOA">Sinaloa</option>
    <option value="SONORA">Sonora</option>
    <option value="TABASCO">Tabasco</option>
    <option value="TAMAULIPAS">Tamaulipas</option>
    <option value="TLAXCALA">Tlaxcala</option>
    <option value="VERACRUZ">Veracruz</option>
    <option value="YUCATÁN">Yucatán</option>
    <option value="ZACATECAS">Zacatecas</option>

    <option value="EXTRANJERO">
      Extranjero
    </option>
  </select>
</div>


{newSocio.domicilio_estado === 'EXTRANJERO' && (
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-1">
      País *
    </label>

    <input
      type="text"
      name="domicilio_pais"
      value={newSocio.domicilio_pais}
      onChange={handleInputChange}
      placeholder="Escriba el país"
      className="w-full px-4 py-2 border border-slate-200 rounded-lg"
      required
    />
  </div>
)}
<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Alcaldía o Municipio *
  </label>

  <SelectorMunicipioSocio
    key={newSocio.domicilio_estado}
    name="domicilio_municipio"
    estado={newSocio.domicilio_estado}
    valor={newSocio.domicilio_municipio}
    onChange={(valor) => setNewSocio((prev) => ({ ...prev, domicilio_municipio: valor }))}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Código Postal *
  </label>

  <input
    type="tel"
    inputMode="numeric"
    pattern="[0-9]*"
    name="domicilio_cp"
    value={newSocio.domicilio_cp}
    onChange={(e) =>
      setNewSocio((prev) => ({
        ...prev,
        domicilio_cp:
          onlyDigitsMax(e.target.value, 5),
      }))
    }
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>


<div className="col-span-full">
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Entre Calles *
  </label>

  <input
    type="text"
    name="domicilio_entre_calles"
    value={newSocio.domicilio_entre_calles}
    onChange={handleInputChange}
    placeholder="Ej. Avenida Juárez y Calle Hidalgo"
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>


<div className="col-span-full">
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Referencias *
  </label>

  <textarea
    name="domicilio_referencias"
    value={newSocio.domicilio_referencias}
    onChange={handleInputChange}
    placeholder="Describa referencias para localizar el domicilio"
    rows={3}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>
<div className="col-span-full mt-3">
  <label className="block text-sm font-semibold text-slate-700 mb-2">
    Tiempo viviendo en ese domicilio *
  </label>
</div>


<div>
  <label className="block text-sm text-slate-600 mb-1">
    Años
  </label>

  <select
    name="tiempo_domicilio_anios"
    value={newSocio.tiempo_domicilio_anios}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione años
    </option>

    {Array.from(
      { length: 30 },
      (_, i) => i + 1
    ).map((numero) => (
      <option
        key={numero}
        value={numero}
      >
        {numero}
      </option>
    ))}
  </select>
</div>


<div>
  <label className="block text-sm text-slate-600 mb-1">
    Meses
  </label>

  <select
    name="tiempo_domicilio_meses"
    value={newSocio.tiempo_domicilio_meses}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione meses
    </option>

    {Array.from(
      { length: 11 },
      (_, i) => i + 1
    ).map((numero) => (
      <option
        key={numero}
        value={numero}
      >
        {numero}
      </option>
    ))}
  </select>
</div>
<div className="col-span-full mt-3">
  <label className="block text-sm font-semibold text-slate-700 mb-2">
    La vivienda es propia, rentada, de un familiar o paga hipoteca *
  </label>
</div>


<div>
  <select
    name="tipo_vivienda"
    value={newSocio.tipo_vivienda}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione
    </option>

    <option value="PROPIA">
      Propia
    </option>

    <option value="RENTADA">
      Rentada
    </option>

    <option value="FAMILIAR">
      De un familiar
    </option>

    <option value="HIPOTECA">
      Paga hipoteca
    </option>
  </select>
</div>


<div>
  <input
    type="text"
    name="vivienda_detalle"
    value={newSocio.vivienda_detalle}
    onChange={handleInputChange}
    maxLength={250}
    placeholder="Especifique detalles de la vivienda *"
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  />
</div>
{/* ================= REDES SOCIALES ================= */}

<div className="col-span-full border-t border-slate-200 pt-5 mt-4">
  <h4 className="font-semibold text-slate-800 mb-3">
    Redes Sociales
  </h4>
</div>


<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Red Social *
  </label>

  <select
    name="red_social"
    value={newSocio.red_social}
   onChange={(e) => {
  const value = e.target.value;

  setNewSocio((prev) => ({
    ...prev,
    red_social: value,

    red_social_otro:
      value === 'OTRO'
        ? prev.red_social_otro
        : '',

    red_social_url:
      value === 'NO'
        ? ''
        : prev.red_social_url,
  }));
}}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
    required
  >
    <option value="">
      Seleccione
    </option>

    <option value="FACEBOOK">
      Facebook
    </option>

    <option value="INSTAGRAM">
      Instagram
    </option>

    <option value="TIKTOK">
      TikTok
    </option>

    <option value="OTRO">
      Otro
    </option>
      <option value="NO">
  No
</option>
  </select>
</div>


{newSocio.red_social === 'OTRO' && (
  <div>
    <label className="block text-sm font-medium text-slate-700 mb-1">
      Escriba el nombre de la red social *
    </label>

    <input
      type="text"
      name="red_social_otro"
      value={newSocio.red_social_otro}
      onChange={handleInputChange}
      className="w-full px-4 py-2 border border-slate-200 rounded-lg"
      required
    />
  </div>
)}


{newSocio.red_social !== 'NO' && (
  <div className="col-span-full">
    <label className="block text-sm font-medium text-slate-700 mb-1">
      Dirección de la red social *
    </label>

    <input
      type="text"
      name="red_social_url"
      value={newSocio.red_social_url}
      onChange={handleInputChange}
      placeholder="Ej. https://facebook.com/usuario o @usuario"
      className="w-full px-4 py-2 border border-slate-200 rounded-lg"
      required
    />
  </div>
)}
         


{/* ================= REFERENCIA FAMILIAR ================= */}
<FormularioReferencia
  titulo="Referencias Familiares"
  datos={referenciaFamiliar}
  setDatos={setReferenciaFamiliar}
  opcionesParentesco={PARENTESCOS_FAMILIARES}
  esReferenciaFamiliar={true}
  fechaNacimientoSocio={newSocio.fecha_nacimiento}
/>


{/* ================= REFERENCIA PERSONAL ================= */}
<FormularioReferencia
  titulo="Referencias Personales"
  datos={referencia}
  setDatos={setReferencia}
  opcionesParentesco={PARENTESCOS_PERSONALES}
/>

{/* ================= BENEFICIARIO ================= */}
<div className="col-span-full border-t-2 border-blue-600 pt-6 mt-6">
  <h4 className="font-semibold text-slate-800 mb-4">
    Beneficiario
  </h4>
</div>

<input
  type="text"
  placeholder="Nombre"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={beneficiario.nombre}
  onChange={(e) => setBeneficiario({ ...beneficiario, nombre: e.target.value })}
/>

<input
  type="text"
  placeholder="Apellido Paterno"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={beneficiario.apellido_paterno}
  onChange={(e) => setBeneficiario({ ...beneficiario, apellido_paterno: e.target.value })}
/>

<input
  type="text"
  placeholder="Apellido Materno"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={beneficiario.apellido_materno}
  onChange={(e) => setBeneficiario({ ...beneficiario, apellido_materno: e.target.value })}
/>

<input
  type="tel"
  inputMode="numeric"
  pattern="[0-9]*"
  placeholder="Teléfono"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={beneficiario.telefono}
  onChange={(e) =>
    setBeneficiario({ ...beneficiario, telefono: onlyDigitsMax(e.target.value, 15) })
  }
/>

<input
  type="text"
  placeholder="Dirección"
  className="col-span-full px-4 py-2 border border-slate-200 rounded-lg"
  value={beneficiario.direccion}
  onChange={(e) => setBeneficiario({ ...beneficiario, direccion: e.target.value })}
/>

<div className="col-span-full">
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Foto beneficiario
  </label>
  <input
    type="file"
    accept="image/png,image/jpeg"
    onChange={(e) => setBeneficiarioFoto(e.target.files[0])}
  />
</div>

<div className="col-span-full">
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Documento beneficiario (PDF)
  </label>
  <input
    type="file"
    accept="application/pdf"
    onChange={(e) => setBeneficiarioDocumento(e.target.files[0])}
  />
</div>

      {/* ================= REFERENCIAS BANCARIAS ================= */}
<div className="col-span-full border-t-2 border-blue-600 pt-6 mt-6">
  <h4 className="font-semibold text-slate-800 mb-4">
    Referencias Bancarias
  </h4>
</div>
<select
  className="col-span-full px-4 py-2 border border-slate-200 rounded-lg"
  value={referenciaBancaria.entidad_bancaria}
  onChange={(e) => {
    const value = e.target.value;

    if (value === "OTRO") {
      setShowBancoModal(true);
      return;
    }

    setReferenciaBancaria((prev) => ({
      ...prev,
      entidad_bancaria: value,
      pais: "México",
      banco_otro: ""
    }));
  }}
>
  <option value="">Seleccione entidad bancaria</option>

  <option value="BBVA México">BBVA México</option>
  <option value="Banco Santander México">Banco Santander México</option>
  <option value="Banco Mercantil del Norte (Banorte)">Banco Mercantil del Norte (Banorte)</option>
  <option value="Banco Nacional de México (Citibanamex)">Banco Nacional de México (Citibanamex)</option>
  <option value="HSBC México">HSBC México</option>
  <option value="Scotiabank Inverlat">Scotiabank Inverlat</option>
  <option value="Banco Inbursa">Banco Inbursa</option>
  <option value="Banco Azteca">Banco Azteca</option>
  <option value="BanCoppel">BanCoppel</option>
  <option value="Banco del Bajío">Banco del Bajío</option>
  <option value="Banca Afirme">Banca Afirme</option>
  <option value="Banca Mifel">Banca Mifel</option>
  <option value="Banco Ve por Más (BX+)">Banco Ve por Más (BX+)</option>
  <option value="Banco Monex">Banco Monex</option>
  <option value="Banco Actinver">Banco Actinver</option>
  <option value="Intercam Banco">Intercam Banco</option>
  <option value="Banco Multiva">Banco Multiva</option>
  <option value="Banco Sabadell">Banco Sabadell</option>
  <option value="CIBanco">CIBanco</option>
  <option value="Banco Base">Banco Base</option>
  <option value="Nubank (Nu México)">Nubank (Nu México)</option>
  <option value="Banco Bineo">Banco Bineo</option>
  <option value="SPIN By OXXO">SPIN By OXXO</option>

  <option value="OTRO">Otro</option>
</select>


<input
  type="text"
  placeholder="Titular de la cuenta"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={referenciaBancaria.titular_cuenta}
  onChange={(e) =>
    setReferenciaBancaria({
      ...referenciaBancaria,
      titular_cuenta: e.target.value
    })
  }
/>

<input
  type="tel"
  inputMode="numeric"
  pattern="[0-9]*"
  placeholder="Número de cuenta"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={referenciaBancaria.numero_cuenta}
  onChange={(e) =>
    setReferenciaBancaria({
      ...referenciaBancaria,
      numero_cuenta: onlyDigitsMax(e.target.value, 20),
    })
  }
/>


<input
  type="tel"
  inputMode="numeric"
  pattern="[0-9]*"
  placeholder="Cuenta Clave"
  className="px-4 py-2 border border-slate-200 rounded-lg"
  value={referenciaBancaria.cuenta_clave}
  onChange={(e) =>
    setReferenciaBancaria({
      ...referenciaBancaria,
      cuenta_clave: onlyDigitsMax(e.target.value, 18),
    })
  }
/>

{/* ================= ESTATUS Y AFILIACIÓN ================= */}
<div className="col-span-full border-t-2 border-blue-600 pt-6 mt-6">
  <h4 className="font-bold text-slate-900 text-lg">
    Estatus y Afiliación
  </h4>
</div>


{/* ================= ESTATUS DEL SOCIO ================= */}
<div>
  <label className="block text-sm font-medium text-slate-700 mb-1">
    Estatus del Socio
  </label>

  <select
    name="estatus"
    value={newSocio.estatus}
    onChange={handleInputChange}
    className="w-full px-4 py-2 border border-slate-200 rounded-lg"
  >
    <option value="activo">Activo</option>
    <option value="inactivo">Inactivo</option>
  </select>
</div>


{/* ================= AHORRO PARA EL RETIRO ================= */}
<div>
  <label className="block text-sm font-medium text-slate-700 mb-2">
    ¿Desea Ahorro para el Retiro?
  </label>

  <div className="flex items-center gap-6 min-h-[42px]">
    <label className="flex items-center gap-2">
      <input
        type="radio"
        checked={ahorroRetiro}
        disabled={consultandoAfore || aforeVinculado}
        onChange={() => setAhorroRetiro(true)}
      />
      Sí
    </label>

    <label className="flex items-center gap-2">
      <input
        type="radio"
        checked={!ahorroRetiro}
        disabled={consultandoAfore || aforeVinculado}
        onChange={() => setAhorroRetiro(false)}
      />
      No
    </label>
  </div>
  {aforeVinculado && <p className="text-xs text-emerald-700 mt-1">Afiliación AFORE vinculada. No se elimina al editar el socio.</p>}
  {consultandoAfore && <p className="text-xs text-slate-500 mt-1">Consultando afiliación...</p>}
</div>


{/* ================= PAGO DE AFILIACIÓN ================= */}
{!editingSocio && (
  <div className="col-span-full">
    <label className="block text-sm font-medium text-slate-700 mb-1">
      Pago de Afiliación
    </label>

    <div className="relative">
      <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-700 font-medium">
        $
      </span>

      <input
        type="number"
        min="0"
        step="0.01"
        value={montoAfiliacion}
        onChange={(e) => {
          setMontoAfiliacion(e.target.value);

          if (errorMonto) {
            setErrorMonto('');
          }
        }}
        placeholder="0.00"
        className={`w-full pl-8 pr-4 py-2 border rounded-lg ${
          errorMonto
            ? 'border-red-500 focus:ring-red-500'
            : 'border-slate-200'
        }`}
        required
      />
    </div>

    {errorMonto && (
      <p className="text-sm text-red-600 mt-1">
        {errorMonto}
      </p>
    )}
  </div>
)}
      
<button
  type="button"
  onClick={abrirConfirmacionRegistro}
  disabled={saving}
  className="col-span-full px-4 py-2 bg-emerald-600 text-white rounded-xl hover:bg-emerald-700 transition-colors font-medium"
>
  {saving
    ? (editingSocio ? 'Actualizando…' : 'Registrando…')
    : (editingSocio ? 'Actualizar Socio' : 'Registrar Socio')}
</button>
                   </form>
        </div>
      </>
    )}

{/* Tabla principal */}
{loading && (
  <p className="text-center text-slate-600">
    Cargando socios...
  </p>
)}

{error && !loading && !showForm && (
  <p className="text-center text-red-500">
    Error: {error}
  </p>
)}

{!loading && !error && sociosList.length === 0 && (
  <p className="text-center text-slate-600">
    No hay socios registrados.
  </p>
)}

{!loading && !error && sociosList.length > 0 && (
  <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
    <h3 className="text-xl font-semibold text-slate-900 mb-4">
      Todos los Socios
    </h3>

    <div className="mb-4 grid grid-cols-1 md:grid-cols-[1fr_260px] gap-3">
  <input
    type="text"
    value={searchSocio}
    onChange={(e) => setSearchSocio(e.target.value)}
    placeholder="Buscar por ID o nombre del socio..."
    className="w-full px-4 py-3 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-emerald-500"
  />

  <select
    value={filtroDocumentacion}
    onChange={(e) => setFiltroDocumentacion(e.target.value)}
    className="w-full px-4 py-3 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-2 focus:ring-amber-500"
  >
    <option value="todos">Todos los socios</option>
    <option value="incompletos">⚠ Información incompleta</option>
    <option value="completos">✓ Información completa</option>
  </select>
</div>

    {/* Vista móvil */}
    <div className="md:hidden space-y-3">
      {sociosFiltrados.map((socio) => (
        <div
          key={socio.id_socio}
          onClick={() => openFicha(socio)}
          className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4 cursor-pointer"
        >
          <div className="flex items-center gap-3">
            <ProtectedImage
              src={socio.foto_url || avatarFallback(socio)}
              alt="avatar"
              className="w-14 h-14 rounded-full object-cover border shrink-0"
            />

                {!socio.documentacion_completa && (
  <button
    type="button"
    onClick={(e) => {
      e.stopPropagation();
      setSocioConFaltantes(socio);
    }}
    className="shrink-0 text-amber-500"
    aria-label="Ver información faltante"
  >
    <svg
      className="w-7 h-7"
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path d="M12.87 3.5a1 1 0 0 0-1.74 0L2.4 18.5A1 1 0 0 0 3.27 20h17.46a1 1 0 0 0 .87-1.5L12.87 3.5ZM12 8a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V9a1 1 0 0 1 1-1Zm0 9a1.25 1.25 0 1 1 0-2.5A1.25 1.25 0 0 1 12 17Z" />
    </svg>
  </button>
)}

            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                Socio #{socio.id_socio}
              </p>

              <p className="font-semibold text-slate-900 break-words">
                {socio.nombre} {socio.apellido_paterno}{' '}
                {socio.apellido_materno}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3">
            <div>
              <p className="text-xs text-slate-500">Correo electrónico</p>
              <p className="text-sm font-medium text-slate-800 break-all">
                {socio.email || '-'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Teléfono</p>
              <p className="text-sm font-medium text-slate-800">
                {socio.telefono || '-'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">Estatus</p>

              <span
                className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-medium ${
                  socio.estatus
                    ? 'bg-green-100 text-green-700'
                    : 'bg-red-100 text-red-700'
                }`}
              >
                {socio.estatus ? 'Activo' : 'Inactivo'}
              </span>
            </div>
          </div>

          {(permisosSocios.puede_editar ||
            permisosSocios.puede_eliminar) && (
            <div className="flex flex-col gap-2 pt-2">
              {permisosSocios.puede_editar && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleEditClick(socio);
                  }}
                  className="w-full px-4 py-2 bg-blue-500 text-white rounded-lg text-sm font-medium hover:bg-blue-600 transition-colors"
                >
                  Editar
                </button>
              )}

              {isAdmin && (
                <button type="button" onClick={e=>{e.stopPropagation();abrirAforeSocio(socio);}}
                  disabled={ocupadoModalAfore || saving}
                  className="w-full px-4 py-2 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-sm font-semibold">
                  AFORE
                </button>
              )}
              {permisosSocios.puede_eliminar && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteClick(socio);
                  }}
                  className="w-full px-4 py-2 bg-red-500 text-white rounded-lg text-sm font-medium hover:bg-red-600 transition-colors"
                >
                  Eliminar
                </button>
              )}
            </div>
          )}
        </div>
      ))}
    </div>

    {/* Vista escritorio */}
    <div className="hidden md:block overflow-x-auto">
      <table className="w-full">
        <thead>
          <tr className="border-b border-slate-200">
            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Foto
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              ID
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Nombre Completo
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Email
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Teléfono
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Estatus
            </th>

            <th className="text-left py-3 px-4 font-semibold text-slate-700">
              Acciones
            </th>
          </tr>
        </thead>

        <tbody>
          {sociosFiltrados.map((socio) => (
            <tr
              key={socio.id_socio}
              className="border-b border-slate-100 hover:bg-slate-50 cursor-pointer"
              onClick={() => openFicha(socio)}
            >
             <td className="py-3 px-4">
  <div className="flex items-center gap-2">
    <ProtectedImage
      src={socio.foto_url || avatarFallback(socio)}
      alt="avatar"
      className="w-10 h-10 rounded-full object-cover border"
    />

    {!socio.documentacion_completa && (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setSocioConFaltantes(socio);
        }}
       title={`Información pendiente: ${(socio.informacion_faltante || []).join(', ')}`}
        className="shrink-0 text-amber-500 hover:text-amber-600"
      >
        <svg
          className="w-6 h-6"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12.87 3.5a1 1 0 0 0-1.74 0L2.4 18.5A1 1 0 0 0 3.27 20h17.46a1 1 0 0 0 .87-1.5L12.87 3.5ZM12 8a1 1 0 0 1 1 1v4a1 1 0 1 1-2 0V9a1 1 0 0 1 1-1Zm0 9a1.25 1.25 0 1 1 0-2.5A1.25 1.25 0 0 1 12 17Z" />
        </svg>
      </button>
    )}
  </div>
</td>

              <td className="py-3 px-4 text-slate-700">
                {socio.id_socio}
              </td>

              <td className="py-3 px-4">
                <div className="font-medium text-slate-900">
                  {socio.nombre} {socio.apellido_paterno}{' '}
                  {socio.apellido_materno}
                </div>
              </td>

              <td className="py-3 px-4 text-slate-700">
                {socio.email}
              </td>

              <td className="py-3 px-4 text-slate-700">
                {socio.telefono}
              </td>

              <td className="py-3 px-4">
                <span
                  className={`px-3 py-1 rounded-full text-xs font-medium ${
                    socio.estatus
                      ? 'bg-green-100 text-green-700'
                      : 'bg-red-100 text-red-700'
                  }`}
                >
                  {socio.estatus ? 'activo' : 'inactivo'}
                </span>
              </td>

              <td className="py-3 px-4">
                <div className="flex space-x-2">
                  {permisosSocios.puede_editar && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEditClick(socio);
                      }}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                      title="Editar"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                        />
                      </svg>
                    </button>
                  )}

                  {isAdmin && (
                    <button type="button" onClick={e=>{e.stopPropagation();abrirAforeSocio(socio);}}
                      disabled={ocupadoModalAfore || saving} title="Consultar o activar AFORE"
                      className="px-2 py-2 text-emerald-700 hover:bg-emerald-50 rounded-lg text-xs font-bold">
                      AFORE
                    </button>
                  )}
                  {permisosSocios.puede_eliminar && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteClick(socio);
                      }}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Eliminar"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                        />
                      </svg>
                    </button>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>
)}
     
      {modalAfore && (
        <div role="dialog" aria-modal="true" aria-label="Afiliación AFORE" className="fixed inset-0 z-[80] bg-black/50 flex justify-center items-center p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 w-full max-w-md space-y-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">Afiliación AFORE</h3>
              <p className="text-sm text-slate-700">{modalAfore.nombre} {modalAfore.apellido_paterno} {modalAfore.apellido_materno}</p>
              <p className="text-xs text-slate-500">Socio #{modalAfore.id_socio}</p>
            </div>
            {ocupadoModalAfore && <p role="status" className="text-sm text-slate-500">Consultando o guardando afiliación...</p>}
            {estadoModalAfore?.linked && <div role="status" className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-800">
              <p className="font-semibold">AFORE vinculado correctamente</p>
              <p className="text-sm mt-1">Afiliado #{estadoModalAfore.id_afiliado}. El socio puede consultar su AFORE al volver a ingresar al portal.</p>
            </div>}
            {estadoModalAfore && !estadoModalAfore.linked && <p className="text-sm text-slate-600">Confirma el alta del AFORE para este socio. Se usarán sus datos existentes sin modificar sus referencias, sus documentos ni su acceso.</p>}
            {errorModalAfore && <p role="alert" className="text-sm text-red-700 bg-red-50 p-3 rounded-xl">{errorModalAfore}</p>}
            <div className="flex justify-end gap-2 flex-wrap">
              <button type="button" disabled={ocupadoModalAfore} onClick={()=>setModalAfore(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 disabled:opacity-50">Cerrar</button>
              {estadoModalAfore && !estadoModalAfore.linked && (
                <button type="button" disabled={ocupadoModalAfore} onClick={activarAforeSocio}
                  className="px-4 py-2 rounded-xl bg-emerald-700 text-white font-semibold disabled:opacity-50">Activar AFORE</button>
              )}
            </div>
          </div>
        </div>
      )}
      {/* Modal ampliado: exclusivamente para registrar un socio nuevo. */}
      {showConfirmRegistro && !editingSocio && (
        <div className="fixed inset-0 z-[90] bg-black/50 flex items-center justify-center p-4">
          <div role="dialog" aria-modal="true" aria-labelledby="alta-socio-titulo"
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] overflow-y-auto">
            <div className="p-5 border-b border-slate-200">
              <h3 id="alta-socio-titulo" className="text-lg font-bold text-slate-900">Confirmar registro de socio</h3>
              <p className="text-sm text-slate-600 mt-1">¿La información capturada es correcta?</p>
            </div>
            <div className="p-5 space-y-5">
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-4">
                <p className="text-sm text-emerald-800">Número de socio sugerido</p>
                <p className="text-3xl font-bold text-emerald-800 mt-1">
                  {altaDatos.cargando ? 'Consultando…' : altaDatos.sugerido===null ? '—' : '#' + altaDatos.sugerido}
                </p>
              </div>
              <fieldset className="space-y-2">
                <legend className="text-sm font-semibold text-slate-800 mb-2">¿Qué número deseas asignar?</legend>
                {[['automatico','Conservar el número sugerido'],['manual','Asignar un número manualmente']].map(([valor,etiqueta]) => (
                  <label key={valor} className="flex items-center gap-3 rounded-lg border border-slate-200 p-3 cursor-pointer text-sm">
                    <input type="radio" name="alta-numero-modo" value={valor}
                      checked={altaDatos.modo===valor} onChange={() => setAltaDatos(prev=>({...prev,modo:valor,error:''}))} />
                    {etiqueta}
                  </label>
                ))}
                {altaDatos.modo==='manual' && (
                  <label className="block text-sm font-medium text-slate-700">
                    Número de socio
                    <input type="text" inputMode="numeric" maxLength={10} value={altaDatos.manual} placeholder="Escribe un número disponible"
                      onChange={e=>setAltaDatos(prev=>({...prev,manual:e.target.value,error:''}))}
                      className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg" />
                  </label>
                )}
                <p className="text-xs text-slate-500">Se comprobará que el número esté libre antes de guardar.</p>
              </fieldset>
              <fieldset className="border-t border-slate-200 pt-4">
                <legend className="text-sm font-semibold text-slate-800 pt-4">¿El nuevo socio fue referido?</legend>
                <div className="grid grid-cols-2 gap-2 mt-2">
                  {[['si','Sí'],['no','No']].map(([valor,etiqueta])=>(
                    <label key={valor} className="flex items-center gap-2 border border-slate-200 rounded-lg p-3 cursor-pointer text-sm">
                      <input type="radio" name="alta-fue-referido" value={valor} checked={altaDatos.referido===valor}
                        onChange={()=>setAltaDatos(prev=>({...prev,referido:valor,nombreReferente:valor==='no'?'':prev.nombreReferente,referenteSocio:valor==='no'?'':prev.referenteSocio,error:''}))} />
                      {etiqueta}
                    </label>
                  ))}
                </div>
                {altaDatos.referido==='si' && (
                  <div className="space-y-3 mt-3">
                    <label className="block text-sm font-medium text-slate-700">
                      ¿Quién lo refirió? Nombre completo *
                      <input type="text" maxLength={200} placeholder="Nombre y apellidos" value={altaDatos.nombreReferente}
                        onChange={e=>setAltaDatos(prev=>({...prev,nombreReferente:e.target.value.toUpperCase(),error:''}))}
                        className="mt-1 w-full px-3 py-2 border border-slate-200 rounded-lg" />
                    </label>
                    <fieldset>
                      <legend className="text-sm font-medium text-slate-700">¿La persona que lo refirió es socio de Fondo Legacy? *</legend>
                      <div className="grid grid-cols-2 gap-2 mt-2">
                        {[['si','Sí'],['no','No']].map(([valor,etiqueta])=>(
                          <label key={valor} className="flex items-center gap-2 border border-slate-200 rounded-lg p-3 cursor-pointer text-sm">
                            <input type="radio" name="alta-referente-socio" value={valor} checked={altaDatos.referenteSocio===valor}
                              onChange={()=>setAltaDatos(prev=>({...prev,referenteSocio:valor,error:''}))} />
                            {etiqueta}
                          </label>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}
              </fieldset>
              {altaDatos.error && <p role="alert" className="text-sm text-red-700 bg-red-50 rounded-lg p-3">{altaDatos.error}</p>}
            </div>
            <div className="p-4 border-t border-slate-200 flex justify-end gap-3 bg-white sticky bottom-0">
              <button type="button" onClick={()=>setShowConfirmRegistro(false)}
                className="px-4 py-2 border border-slate-200 rounded-xl text-slate-700 font-medium">Cancelar</button>
              <button type="button" onClick={confirmarNuevaAlta} disabled={saving || altaDatos.cargando || altaDatos.sugerido===null}
                className="px-4 py-2 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 disabled:opacity-50">Confirmar registro</button>
            </div>
          </div>
        </div>
      )}
      {/* Modal Confirmar Registro (edición sin cambios) */}
      {showConfirmRegistro && editingSocio && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full text-center">
            <h3 className="text-lg font-bold text-slate-900 mb-4">
              ¿La información capturada es correcta?
            </h3>

            <div className="flex justify-center gap-4">
              <button
               onClick={() => {
  setShowConfirmRegistro(false);

  if (socioFormRef.current) {
    socioFormRef.current.requestSubmit();
  }
}}
                className="px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-medium"
              >
                Sí
              </button>

              <button
                onClick={() => setShowConfirmRegistro(false)}
                className="px-5 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 font-medium"
              >
                No
              </button>
            </div>
          </div>
        </div>
      )}
{/* Modal Banco Otro */}
{showBancoModal && (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
    <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full">
      <h3 className="text-lg font-bold text-slate-900 mb-4">
        Ingresa el nombre del banco
      </h3>

      <input
        type="text"
        placeholder="Nombre del banco"
        className="w-full px-4 py-2 border border-slate-200 rounded-lg mb-3"
        value={bancoPersonalizado.nombre}
        onChange={(e) =>
          setBancoPersonalizado((prev) => ({ ...prev, nombre: e.target.value }))
        }
      />

      <input
        type="text"
        placeholder="País"
        className="w-full px-4 py-2 border border-slate-200 rounded-lg mb-4"
        value={bancoPersonalizado.pais}
        onChange={(e) =>
          setBancoPersonalizado((prev) => ({ ...prev, pais: e.target.value }))
        }
      />

      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={() => {
            setShowBancoModal(false);
            setBancoPersonalizado({ nombre: "", pais: "" });
            // Regresar select a vacío para evitar que se quede en "OTRO" sin datos
            setReferenciaBancaria((prev) => ({
              ...prev,
              entidad_bancaria: "",
              banco_otro: "",
              pais: "México",
            }));
          }}
          className="px-4 py-2 bg-slate-200 text-slate-800 rounded-xl hover:bg-slate-300 font-medium"
        >
          Cancelar
        </button>

        <button
          type="button"
          onClick={() => {
           const nombre = textoMayusculas(bancoPersonalizado.nombre);
const pais = textoMayusculas(bancoPersonalizado.pais);

            if (!nombre || !pais) return;

            setReferenciaBancaria((prev) => ({
              ...prev,
              entidad_bancaria: "OTRO",
              banco_otro: nombre,
              pais,
            }));

            setShowBancoModal(false);
          }}
          className="px-4 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-medium"
        >
          Guardar
        </button>
      </div>
    </div>
  </div>
)}

{/* MODAL INFORMACIÓN FALTANTE */}
{socioConFaltantes && (
  <InformacionPendienteSocio key={socioConFaltantes.id_socio} socio={socioConFaltantes}
    isAdmin={isAdmin} puedeEditar={permisosSocios.puede_editar}
    onCerrar={()=>setSocioConFaltantes(null)}
    onEditar={()=>{
      const socio = socioConFaltantes;
      setSocioConFaltantes(null);
      handleEditClick(socio);
    }}
    onActualizado={()=>fetchSocios(false)} />
)}

      {/* Modal confirmar eliminación */}
      {showConfirmModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full text-center">
            <h3 className="text-xl font-bold text-slate-900 mb-4">Confirmar Eliminación</h3>
            <p className="text-slate-700 mb-6">
              ¿Estás seguro de eliminar al socio <strong>{socioToDelete?.nombre} {socioToDelete?.apellido_paterno}</strong>?
              Esta acción es irreversible.
            </p>
            <div className="flex justify-center space-x-4">
              <button
                onClick={cancelDelete}
                className="px-5 py-2 bg-slate-200 text-slate-800 rounded-xl hover:bg-slate-300 transition-colors font-medium"
              >
                Cancelar
              </button>
              <button
                onClick={confirmDelete}
                className="px-5 py-2 bg-red-600 text-white rounded-xl hover:bg-red-700 transition-colors font-medium"
                disabled={loading}
              >
                {loading ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
     {/* ================= FICHA DEL SOCIO ================= */}
{showFicha && socioFicha && (

        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
       <div className="bg-white rounded-2xl shadow-xl p-5 md:p-8 max-w-4xl w-full relative max-h-[90vh] overflow-y-auto text-base">

 
            <button
              onClick={closeFicha}
              className="absolute top-3 right-3 text-slate-500 hover:text-slate-800"
            >
              ✕
            </button>

            <div className="flex items-center gap-4 mb-4">
              <ProtectedImage
                src={socioFicha.foto_url || avatarFallback(socioFicha)}
                alt="avatar"
                className="w-20 h-20 rounded-full object-cover border"
              />
              <div>
                <h3 className="text-xl font-bold text-slate-900">
                  {socioFicha.nombre} {socioFicha.apellido_paterno} {socioFicha.apellido_materno}
                </h3>
                <p className="text-slate-600">{socioFicha.email}</p>
                {isAdmin && <ReferidoFichaSocio key={socioFicha.id_socio} idSocio={socioFicha.id_socio} />}
              </div>
            </div>
            {isAdmin && <div className="mb-4">
              <ComprobantesIngresoPrestamo key={socioFicha.id_socio} idSocio={socioFicha.id_socio}
                ocultarVacio onActualizado={() => fetchSocios(false)} />
            </div>}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-3 text-sm md:text-base">

  <div>
    <span className="font-semibold">ID Socio:</span>
    <p>{socioFicha.id_socio}</p>
  </div>

  <div>
  <span className="font-semibold">Miembro desde:</span>
 <p>{fmtFecha(socioFicha?.miembro_desde)}</p>


</div>



  <div>
    <span className="font-semibold">Teléfono:</span>
    <p>{socioFicha.telefono}</p>
  </div>

<div>
  <span className="font-semibold">
    Documento:
  </span>

  <p>
    {socioFicha.tipo_documento_identidad || '-'}
  </p>

  {socioFicha.documento_identidad_path && (
    <button
      type="button"
      onClick={() =>
        abrirDocumentoIdentidadSocio(
          socioFicha.documento_identidad_path
        )
      }
      className="
        inline-block
        mt-2
        px-3
        py-1.5
        bg-emerald-600
        hover:bg-emerald-700
        text-white
        rounded-lg
        text-xs
        font-medium
        w-full
        sm:w-auto
      "
    >
      Ver Documento
    </button>
  )}
</div>


<div>
  <span className="font-semibold">
    Estado Civil:
  </span>

  <p>
    {socioFicha.estado_civil || '-'}
  </p>
</div>


{(
  socioFicha.estado_civil === 'CASADO' ||
  socioFicha.estado_civil === 'UNION_LIBRE'
) && (
  <div className="col-span-full">
    <span className="font-semibold">
      Esposo(a) / Pareja:
    </span>

    <p>
      {socioFicha.nombre_pareja || '-'}
    </p>
  </div>
)}


<div>
  <span className="font-semibold">
    Dependientes económicos:
  </span>

  <p>
    {socioFicha.dependientes_economicos ?? '-'}
  </p>
</div>


<div className="col-span-full mt-4">
  <h4 className="font-bold text-slate-900 text-lg">
    Dirección completa donde vive
  </h4>
</div>


<div>
  <span className="font-semibold">
    Calle:
  </span>

  <p>
    {socioFicha.domicilio_calle || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Número:
  </span>

  <p>
    {socioFicha.domicilio_numero || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Edificio:
  </span>

  <p>
    {socioFicha.domicilio_edificio || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Colonia:
  </span>

  <p>
    {socioFicha.domicilio_colonia || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Alcaldía / Municipio:
  </span>

  <p>
    {socioFicha.domicilio_municipio || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Código Postal:
  </span>

  <p>
    {socioFicha.domicilio_cp ||
      socioFicha.cp ||
      '-'}
  </p>
</div>


<div className="col-span-full">
  <span className="font-semibold">
    Entre Calles:
  </span>

  <p>
    {socioFicha.domicilio_entre_calles || '-'}
  </p>
</div>


<div className="col-span-full">
  <span className="font-semibold">
    Referencias:
  </span>

  <p>
    {socioFicha.domicilio_referencias || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Tiempo en domicilio:
  </span>

  <p>
    {socioFicha.tiempo_domicilio_anios || '-'} años,{' '}
    {socioFicha.tiempo_domicilio_meses || '-'} meses
  </p>
</div>


<div>
  <span className="font-semibold">
    Tipo de vivienda:
  </span>

  <p>
    {socioFicha.tipo_vivienda || '-'}
  </p>
</div>


<div className="col-span-full">
  <span className="font-semibold">
    Detalles de vivienda:
  </span>

  <p>
    {socioFicha.vivienda_detalle || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Red Social:
  </span>

  <p>
    {socioFicha.red_social === 'OTRO'
      ? socioFicha.red_social_otro
      : socioFicha.red_social || '-'}
  </p>
</div>


<div>
  <span className="font-semibold">
    Dirección de Red Social:
  </span>

  <p className="break-all">
    {socioFicha.red_social_url || '-'}
  </p>
</div>

  <div>
    <span className="font-semibold">Fecha de nacimiento:</span>
    <p>{fmtFecha(socioFicha?.fecha_nacimiento)}</p>


  </div>

  <div>
    <span className="font-semibold">Estatus:</span>
    <p>{socioFicha.estatus ? 'Activo' : 'Inactivo'}</p>
  </div>

</div>

{/* REFERENCIAS FAMILIARES */}
{refsFamiliaresFicha.length > 0 && (
  <div className="mt-4 border-t border-slate-200 pt-4">

    <h4 className="font-bold text-slate-900 text-lg mb-3">
      Referencias Familiares
    </h4>

    {refsFamiliaresFicha.map((r) => (
      <div
        key={r.id_referencia_familiar}
        className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm md:text-base"
      >

        <div className="col-span-full">
          <strong>Nombre:</strong>{' '}
          {r.nombre} {r.apellido_paterno} {r.apellido_materno}
        </div>

        <div>
          <strong>Teléfono:</strong>{' '}
          {r.telefono || '-'}
        </div>

        <div>
          <strong>Parentesco:</strong>{' '}
          {r.parentesco || '-'}
        </div>

        <div>
          <strong>Tiempo de conocerlo:</strong>{' '}
          {r.tiempo_conocer_anios ?? '-'} años,{' '}
          {r.tiempo_conocer_meses ?? '-'} meses
        </div>

        <div className="col-span-full mt-2">
          <strong>Dirección completa:</strong>
        </div>

        <div>
          <strong>Calle:</strong>{' '}
          {r.domicilio_calle || '-'}
        </div>

        <div>
          <strong>Número:</strong>{' '}
          {r.domicilio_numero || '-'}
        </div>

        <div>
          <strong>Edificio:</strong>{' '}
          {r.domicilio_edificio || '-'}
        </div>

        <div>
          <strong>Colonia:</strong>{' '}
          {r.domicilio_colonia || '-'}
        </div>

        <div>
          <strong>Estado:</strong>{' '}
          {r.domicilio_estado || '-'}
        </div>

        {r.domicilio_estado === 'EXTRANJERO' && (
          <div>
            <strong>País:</strong>{' '}
            {r.domicilio_pais || '-'}
          </div>
        )}

        <div>
          <strong>Alcaldía / Municipio:</strong>{' '}
          {r.domicilio_municipio || '-'}
        </div>

        <div>
          <strong>Código Postal:</strong>{' '}
          {r.domicilio_cp || '-'}
        </div>

        <div className="col-span-full">
          <strong>Entre Calles:</strong>{' '}
          {r.domicilio_entre_calles || '-'}
        </div>

        <div className="col-span-full">
          <strong>Referencias:</strong>{' '}
          {r.domicilio_referencias || '-'}
        </div>

      </div>
    ))}
  </div>
)}

{/* REFERENCIAS PERSONALES */}
{refsFicha.length > 0 && (
  <div className="mt-4 border-t border-slate-200 pt-4">

    <h4 className="font-bold text-slate-900 text-lg mb-3">
      Referencias Personales
    </h4>

    {refsFicha.map((r) => (
      <div
        key={r.id_referencia}
        className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-2 text-sm md:text-base"
      >

        <div className="col-span-full">
          <strong>Nombre:</strong>{' '}
          {r.nombre} {r.apellido_paterno} {r.apellido_materno}
        </div>

        <div>
          <strong>Teléfono:</strong>{' '}
          {r.telefono || '-'}
        </div>

        <div>
          <strong>Relación:</strong>{' '}
          {r.parentesco || '-'}
        </div>

        <div>
          <strong>Tiempo de conocerlo:</strong>{' '}
          {r.tiempo_conocer_anios ?? '-'} años,{' '}
          {r.tiempo_conocer_meses ?? '-'} meses
        </div>

        <div className="col-span-full mt-2">
          <strong>Dirección completa:</strong>
        </div>

        <div>
          <strong>Calle:</strong>{' '}
          {r.domicilio_calle || '-'}
        </div>

        <div>
          <strong>Número:</strong>{' '}
          {r.domicilio_numero || '-'}
        </div>

        <div>
          <strong>Edificio:</strong>{' '}
          {r.domicilio_edificio || '-'}
        </div>

        <div>
          <strong>Colonia:</strong>{' '}
          {r.domicilio_colonia || '-'}
        </div>

        <div>
          <strong>Estado:</strong>{' '}
          {r.domicilio_estado || '-'}
        </div>

        {r.domicilio_estado === 'EXTRANJERO' && (
          <div>
            <strong>País:</strong>{' '}
            {r.domicilio_pais || '-'}
          </div>
        )}

        <div>
          <strong>Alcaldía / Municipio:</strong>{' '}
          {r.domicilio_municipio || '-'}
        </div>

        <div>
          <strong>Código Postal:</strong>{' '}
          {r.domicilio_cp || '-'}
        </div>

        <div className="col-span-full">
          <strong>Entre Calles:</strong>{' '}
          {r.domicilio_entre_calles || '-'}
        </div>

        <div className="col-span-full">
          <strong>Referencias:</strong>{' '}
          {r.domicilio_referencias || '-'}
        </div>

      </div>
    ))}
  </div>
)}

{/* BENEFICIARIO */}
{benefFicha.length > 0 && (
  <div className="mt-6">
    <h4 className="font-semibold text-slate-800 text-lg mb-3 mt-6">Beneficiario</h4>
    {benefFicha.map((b) => (
      <div key={b.id_beneficiario} className="mb-3">
        <p><strong>Nombre:</strong> {b.nombre} {b.apellido_paterno} {b.apellido_materno}</p>
        <p><strong>Teléfono:</strong> {b.telefono}</p>
        <p><strong>Dirección:</strong> {b.direccion}</p>

      {b.foto_url && (
  isMobile ? (
    <button
      type="button"
      onClick={() => setPreviewFile({ type: 'image', url: b.foto_url })}
      className="inline-block mt-2 mr-2 px-3 py-1 bg-blue-600 text-white rounded-lg text-xs"
    >
      Ver Foto
    </button>
  ) : (
    <ProtectedLink
      href={b.foto_url}
      target="_blank"
      rel="noreferrer"
      className="inline-block mt-2 mr-2 px-3 py-1 bg-blue-600 text-white rounded-lg text-xs"
    >
      Ver Foto
    </ProtectedLink>
  )
)}

{b.documentos_url && (
  isMobile ? (
    <button
      type="button"
      onClick={() => setPreviewFile({ type: 'pdf', url: b.documentos_url })}
      className="inline-block mt-2 px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs"
    >
      Ver Documento
    </button>
  ) : (
    <ProtectedLink
      href={b.documentos_url}
      target="_blank"
      rel="noreferrer"
      className="inline-block mt-2 px-3 py-1 bg-emerald-600 text-white rounded-lg text-xs"
    >
      Ver Documento
    </ProtectedLink>
  )
)}
      </div>
    ))}
  </div>
)}

{/* REFERENCIAS BANCARIAS */}
{bancoFicha.length > 0 && (
  <div className="mt-6">
    <h4 className="font-semibold text-slate-800 text-lg mb-3 mt-6">
      Referencias Bancarias
    </h4>

    {bancoFicha.map((b) => (
      <div key={b.id_referencia_bancaria} className="mb-3">
        <p><strong>Entidad:</strong> {b.entidad_bancaria}</p>
        <p><strong>País:</strong> {b.pais}</p>
        <p><strong>Titular:</strong> {b.titular_cuenta}</p>
        <p><strong>Número de cuenta:</strong> {b.numero_cuenta}</p>
        <p><strong>Cuenta CLABE:</strong> {b.cuenta_clave}</p>
      </div>
    ))}
  </div>
)}

                    </div>
        </div>
      )}

{/* ================= MODAL DE CÁMARA ================= */}
{showCameraModal && (
  <div className="fixed inset-0 bg-black/70 z-[10000] flex items-center justify-center p-2 md:p-4">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[96vh] overflow-hidden flex flex-col">
      {/* Encabezado */}
      <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
        <div>
          <h3 className="text-lg font-bold text-slate-900">
            Tomar foto del socio
          </h3>

          <p className="text-sm text-slate-500">
            Coloque el rostro dentro del encuadre
          </p>
        </div>

        <button
          type="button"
          onClick={cerrarCamara}
          className="shrink-0 px-3 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
        >
          Cerrar
        </button>
      </div>

      {/* Cámara */}
      <div className="relative bg-black flex-1 min-h-[320px] md:min-h-[500px] flex items-center justify-center overflow-hidden">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={`
            w-full
            h-full
            object-contain
            ${
              cameraFacingMode === 'user'
                ? 'scale-x-[-1]'
                : ''
            }
          `}
        />

        {/* Guía del rostro */}
        {!cameraError && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="w-52 h-64 md:w-64 md:h-80 rounded-[50%] border-4 border-white/70 shadow-lg" />
          </div>
        )}

        {cameraStarting && (
          <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
            <p className="text-white font-medium">
              Activando cámara...
            </p>
          </div>
        )}

        {cameraError && (
          <div className="absolute inset-0 bg-black/80 flex items-center justify-center p-6">
            <div className="max-w-md text-center">
              <p className="text-red-300 font-semibold">
                {cameraError}
              </p>

              <button
                type="button"
                onClick={() =>
                  iniciarCamara(
                    cameraFacingMode
                  )
                }
                className="mt-4 px-4 py-2 bg-white text-slate-900 rounded-lg"
              >
                Intentar nuevamente
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Canvas invisible */}
      <canvas
        ref={canvasRef}
        className="hidden"
      />

      {/* Acciones */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-4 border-t border-slate-200">
        <button
          type="button"
          onClick={cambiarCamara}
          disabled={
            cameraStarting ||
            !!cameraError
          }
          className="w-full px-4 py-2.5 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200 disabled:opacity-50"
        >
          🔄 Cambiar cámara
        </button>

        <button
          type="button"
          onClick={capturarFoto}
          disabled={
            cameraStarting ||
            !!cameraError
          }
          className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700 disabled:opacity-50 font-semibold"
        >
          📸 Capturar foto
        </button>

        <button
          type="button"
          onClick={cerrarCamara}
          className="w-full px-4 py-2.5 bg-red-100 text-red-700 rounded-lg hover:bg-red-200"
        >
          Cancelar
        </button>
      </div>
    </div>
  </div>
)}

      {/* MODAL PREVIEW SOLO MÓVIL */}
      {previewFile && (
        <div className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center p-3 z-[9999]">
          <div className="bg-white rounded-2xl shadow-xl w-full h-[90vh] relative overflow-hidden">

            <button
              type="button"
              onClick={() => setPreviewFile(null)}
              className="absolute top-3 right-3 z-10 bg-red-600 text-white w-9 h-9 rounded-full font-bold"
            >
              ✕
            </button>

            {previewFile.type === "image" && (
              <div className="w-full h-full flex items-center justify-center bg-slate-100 p-4">
                <ProtectedImage
                  src={previewFile.url}
                  alt=""
                  className="max-w-full max-h-full object-contain"
                />
              </div>
            )}

            {previewFile.type === "pdf" && (
              <ProtectedFrame
                src={previewFile.url}
                title="Documento"
                className="w-full h-full"
              />
            )}

          </div>
        </div>
      )}

    </div>

  );
};

export default SociosModule;
