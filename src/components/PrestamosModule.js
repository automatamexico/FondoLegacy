import ImportePrivado from './ImportePrivado';
import { useResponsablesMovimientos } from '../utils/responsablesMovimientos';
import ComprobantesIngresoPrestamo, { SelectorComprobanteIngreso, guardarComprobanteIngreso } from './ComprobantesIngresoPrestamo';
import { abrirVistaCorridaPrestamo } from '../utils/previewControlPrestamo';
import SaldoPrestamo, { CAMPOS_PRESTAMO_SALDO, calcularSaldoActual, agruparSaldosPrestamos, leerFilasSaldoPrestamos, leerPrestamosSaldoSocio } from './SaldoPrestamo';
import EstadoOrigenPago from './EstadoOrigenPago';
import { cargarFoliosPagos, leerPagosCompletos, esCompensacionPago, nombreCuota } from '../utils/foliosPagos';
import CompensacionAhorroModal, {etiquetaPago} from './CompensacionAhorroModal';
import { ProtectedImage, ProtectedFrame } from './ProtectedAsset';
import { authenticatedFetch as fetch } from '../supabaseClient';
import DistribuirPagoIntereses, { calcularBasePago, registrarPagoDistribuido } from './DistribuirPagoIntereses';
// src/components/PrestamosModule.js
import React, { useState, useEffect, useRef, useLayoutEffect } from 'react';
import { convertirFechaHoraLocal } from '../utils/dateFormatter';

const SUPABASE_URL = 'https://ubfkhtkmlvutwdivmoff.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InViZmtodGttbHZ1dHdkaXZtb2ZmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTA4MTc5NTUsImV4cCI6MjA2NjM5Mzk1NX0.c0iRma-dnlL29OR3ffq34nmZuj_ViApBTMG-6PEX_B4';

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

const TIPOS_CONTRATO_PRESTAMO = [
  'Contrato Fijo',
  'Contrato Eventual',
  'Becario',
  'Medio Tiempo',
  'Temporal',
];

const TIPOS_COMPROBANTE_PRESTAMO = [
  'Recibo de Nómina',
  'Estado de cuenta',
  'Recibo de Honorarios',
  'Talón de Pensión',
];

const normalizarOpcionPrestamo = (valor) => String(valor || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .trim()
  .toUpperCase();

// Respeta valores de expedientes anteriores sin volver a ofrecerlos como opciones nuevas.
const SelectorOpcionPrestamo = ({ opciones, valor, onChange, etiqueta }) => {
  const coincidencia = opciones.find((opcion) =>
    normalizarOpcionPrestamo(opcion) === normalizarOpcionPrestamo(valor)
  );

  return (
    <select
      aria-label={etiqueta}
      value={coincidencia || valor || ''}
      onChange={(e) => onChange(e.target.value)}
      className="w-full px-3 py-2 border rounded-lg"
    >
      <option value="">Seleccione una opción</option>
      {valor && !coincidencia && (
        <option value={valor} disabled>{valor} (registro anterior)</option>
      )}
      {opciones.map((opcion) => (
        <option key={opcion} value={opcion}>{opcion}</option>
      ))}
    </select>
  );
};

const MUNICIPIO_OTRO = '__OTRO_MUNICIPIO__';

const SelectorMunicipioPrestamo = ({ estado, valor, onChange, etiqueta = 'Alcaldía o Municipio' }) => {
  const [otroSeleccionado, setOtroSeleccionado] = useState(false);
  const opciones = MUNICIPIOS_POR_ESTADO[estado] || [];
  const coincidencia = opciones.find((municipio) =>
    normalizarOpcionPrestamo(municipio) === normalizarOpcionPrestamo(valor)
  );
  const manual = otroSeleccionado || Boolean(valor && !coincidencia);

  // Para domicilios fuera de México, el campo sigue siendo de captura libre.
  if (estado === 'EXTRANJERO') {
    return (
      <input
        type="text"
        placeholder={etiqueta}
        aria-label={etiqueta}
        value={valor || ''}
        onChange={(e) => onChange(e.target.value)}
        className="px-3 py-2 border rounded-lg"
      />
    );
  }

  return (
    <div className="min-w-0">
      <select
        aria-label={etiqueta}
        value={manual ? MUNICIPIO_OTRO : (coincidencia || '')}
        disabled={!estado && !manual}
        onChange={(e) => {
          const seleccion = e.target.value;
          const esOtro = seleccion === MUNICIPIO_OTRO;
          setOtroSeleccionado(esOtro);
          onChange(esOtro ? '' : seleccion);
        }}
        className="w-full px-3 py-2 border rounded-lg"
      >
        <option value="">{estado ? etiqueta : 'Seleccione primero el estado'}</option>
        {opciones.map((municipio) => (
          <option key={municipio} value={municipio}>{municipio}</option>
        ))}
        <option value={MUNICIPIO_OTRO}>Otro</option>
      </select>
      {manual && (
        <input
          type="text"
          aria-label="Escribe la alcaldía o municipio"
          placeholder="Escribe la alcaldía o municipio"
          value={valor || ''}
          onChange={(e) => onChange(e.target.value)}
          className="mt-2 w-full px-3 py-2 border rounded-lg"
        />
      )}
    </div>
  );
};

// ================= DOCUMENTOS HEREDADOS / BUSCADOR DE SOCIOS =================
const documentoTexto = (valor) => String(valor ?? '').normalize('NFC')
  .trim().replace(/\s+/g, ' ').toUpperCase();

const camposDomicilioDocumento = [
  'calle', 'numero', 'edificio', 'colonia', 'estado', 'municipio', 'cp',
];
const firmaDomicilioDocumento = (datos, prefijo) => [
  ...camposDomicilioDocumento.map((campo) => documentoTexto(datos?.[prefijo + campo])),
  documentoTexto(datos?.[prefijo + 'estado']) === 'EXTRANJERO'
    ? documentoTexto(datos?.[prefijo + 'pais']) : '',
];
const firmaAvalDocumento = (datos) => JSON.stringify([
  documentoTexto(datos?.nombre), documentoTexto(datos?.celular),
  ...firmaDomicilioDocumento(datos, 'domicilio_'),
]);
const firmaPropiedadDocumento = (datos) => JSON.stringify([
  documentoTexto(datos?.propiedad_pertenece_a ?? datos?.pertenece_a),
  documentoTexto(datos?.propiedad_tipo), ...firmaDomicilioDocumento(datos, 'propiedad_'),
  documentoTexto(datos?.propiedad_documentacion),
]);
const firmaVehiculoDocumento = (datos) => JSON.stringify([
  documentoTexto(datos?.vehiculo_pertenece_a ?? datos?.pertenece_a),
  documentoTexto(datos?.vehiculo_marca), documentoTexto(datos?.vehiculo_modelo),
  documentoTexto(datos?.vehiculo_anio), documentoTexto(datos?.vehiculo_documentacion),
]);

const documentosPreviosVacios = () => ({ socioId: '', firmaAval: null, aval: null, propiedad: null, vehiculo: null });
const reemplazosDocumentosVacios = () => ({ aval: false, propiedad: false, vehiculo: false });

const documentoHeredable = (registro, tipo, socioId) => {
  if (!registro || String(registro.id_socio) !== String(socioId)) return null;
  const ruta = tipo === 'aval' ? registro.identificacion_path : registro.documento_path;
  // Sólo permitimos rutas relativas del bucket privado que ya usa Préstamos.
  if (typeof ruta !== 'string' || !/^prestamo_\d+\/.+\.(pdf|jpe?g|png)$/i.test(ruta) ||
      ruta.split('/').some((segmento) => !segmento || segmento === '..' || segmento === '.')) return null;
  if (tipo === 'aval' && (!documentoTexto(registro.nombre) || !documentoTexto(registro.celular))) return null;
  if (tipo !== 'aval' && !['SOLICITANTE', 'AVAL'].includes(registro.pertenece_a)) return null;
  if (tipo === 'propiedad' && (!registro.propiedad_tipo || !documentoTexto(registro.propiedad_calle))) return null;
  if (tipo === 'vehiculo' && (!documentoTexto(registro.vehiculo_marca) ||
      !documentoTexto(registro.vehiculo_modelo) || !registro.vehiculo_anio)) return null;
  const firma = tipo === 'aval' ? firmaAvalDocumento(registro)
    : tipo === 'propiedad' ? firmaPropiedadDocumento(registro) : firmaVehiculoDocumento(registro);
  return { ruta, firma, disponible: false };
};

const calcularDocumentosReutilizables = (anteriores, reemplazos, socioId, evaluacion, aval, garantias) => {
  const resultado = { aval: null, propiedad: null, vehiculo: null };
  if (!socioId || anteriores.socioId !== String(socioId)) return resultado;
  const mismoAval = evaluacion.cuenta_con_aval && !reemplazos.aval &&
    anteriores.firmaAval && anteriores.firmaAval === firmaAvalDocumento(aval);
  const reutilizar = (tipo, activo, firma, propietario) => {
    const previo = anteriores[tipo];
    if (!activo || reemplazos[tipo] || !previo?.disponible || previo.firma !== firma) return null;
    if (propietario === 'AVAL' && !mismoAval) return null;
    return previo.ruta;
  };
  resultado.aval = reutilizar('aval', mismoAval, firmaAvalDocumento(aval));
  resultado.propiedad = reutilizar('propiedad', evaluacion.tiene_propiedades === 'SI',
    firmaPropiedadDocumento(garantias), garantias.propiedad_pertenece_a);
  resultado.vehiculo = reutilizar('vehiculo', evaluacion.tiene_automovil === 'SI',
    firmaVehiculoDocumento(garantias), garantias.vehiculo_pertenece_a);
  return resultado;
};

const EstadoDocumentoHeredado = ({ anterior, ruta, cargando, onVer, onOtro, textoOtro }) => {
  if (!anterior) return null;
  if (!ruta) {
    return (
      <p className="mb-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800" role="status">
        {anterior.disponible
          ? 'Los datos ya no corresponden al documento anterior. Adjunte el documento actualizado.'
          : 'El archivo anterior no está disponible. Adjunte el documento nuevamente.'}
      </p>
    );
  }
  return (
    <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3">
      <p className="text-sm font-semibold text-emerald-800">Documento del préstamo anterior</p>
      <p className="mt-1 text-xs text-emerald-700">Se conservará si corresponde a los mismos datos. Puede sustituirlo si es necesario.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="button" onClick={onVer} disabled={cargando}
          className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
          {cargando ? 'Abriendo...' : 'Ver documento'}
        </button>
        <button type="button" onClick={onOtro}
          className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-800">
          {textoOtro}
        </button>
      </div>
    </div>
  );
};

const TAMANO_PAGINA_SOCIOS_PRESTAMO = 20;
const etiquetaSocioPrestamo = (socio) => '#' + socio.id_socio + ' — ' +
  [socio.nombre, socio.apellido_paterno, socio.apellido_materno].filter(Boolean).join(' ');

const parametrosSociosPrestamo = (busqueda, pagina = 0, idExacto = '') => {
  const parametros = new URLSearchParams({
    select: 'id_socio,nombre,apellido_paterno,apellido_materno',
    order: 'id_socio.asc',
    // Una fila adicional sólo indica si existe una siguiente página.
    limit: String(idExacto ? 1 : TAMANO_PAGINA_SOCIOS_PRESTAMO + 1),
    offset: String(idExacto ? 0 : pagina * TAMANO_PAGINA_SOCIOS_PRESTAMO),
  });
  const texto = String(idExacto || busqueda || '').trim();
  if (/^#?\s*\d+$/.test(texto)) {
    parametros.set('id_socio', 'eq.' + texto.replace(/[^\d]/g, ''));
  } else if (texto) {
    // Palabras independientes: nombres y apellidos pueden estar en cualquier orden.
    // La expresión se forma únicamente con caracteres alfanuméricos, no con
    // operadores introducidos por el usuario.
    const palabras = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().match(/[a-z0-9]+/g)?.slice(0, 8) || [];
    const equivalencias = { a: '[aáàäâ]', e: '[eéèëê]', i: '[iíìïî]',
      o: '[oóòöô]', u: '[uúùüû]', n: '[nñ]' };
    if (palabras.length) {
      const condiciones = palabras.map((palabra) => {
        const patron = Array.from(palabra.slice(0, 40)).map((c) => equivalencias[c] || c).join('');
        return 'or(' + ['nombre', 'apellido_paterno', 'apellido_materno']
          .map((columna) => columna + '.imatch.' + patron).join(',') + ')';
      });
      parametros.set('and', '(' + condiciones.join(',') + ')');
    } else {
      parametros.set('id_socio', 'eq.0');
    }
  }
  return parametros.toString();
};

const consultarSociosPrestamo = async (busqueda, pagina, idExacto, signal) => {
  const respuesta = await fetch(
    SUPABASE_URL + '/rest/v1/socios?' + parametrosSociosPrestamo(busqueda, pagina, idExacto),
    {
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      signal,
    }
  );
  if (!respuesta.ok) throw new Error('No se pudieron consultar los socios.');
  const filas = await respuesta.json();
  if (!Array.isArray(filas)) throw new Error('Respuesta inválida al consultar los socios.');
  return filas;
};

const SelectorSocioNuevoPrestamo = ({ valor, onChange, disabled, socioFijo }) => {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(0);
  const [filas, setFilas] = useState([]);
  const [hayMas, setHayMas] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [seleccionado, setSeleccionado] = useState(null);

  useEffect(() => {
    if (!abierto) return;
    const controller = new AbortController();
    let vigente = true;
    setCargando(true);
    setError('');
    setFilas([]);
    setHayMas(false);
    const timer = setTimeout(async () => {
      try {
        const datos = await consultarSociosPrestamo(busqueda, pagina, '', controller.signal);
        if (!vigente) return;
        setFilas(datos.slice(0, TAMANO_PAGINA_SOCIOS_PRESTAMO));
        setHayMas(datos.length > TAMANO_PAGINA_SOCIOS_PRESTAMO);
      } catch (_) {
        if (vigente) setError('No se pudieron cargar los socios. Cierre y abra el listado para reintentar.');
      } finally {
        if (vigente) setCargando(false);
      }
    }, busqueda.trim() ? 250 : 0);
    return () => { vigente = false; clearTimeout(timer); controller.abort(); };
  }, [abierto, busqueda, pagina]);

  useEffect(() => {
    if (!valor || String(seleccionado?.id_socio) === String(valor)) return;
    const controller = new AbortController();
    let vigente = true;
    consultarSociosPrestamo('', 0, String(valor), controller.signal)
      .then((datos) => { if (vigente && datos[0]) setSeleccionado(datos[0]); })
      .catch(() => {});
    return () => { vigente = false; controller.abort(); };
  }, [valor, seleccionado]);

  const etiqueta = valor
    ? String(seleccionado?.id_socio) === String(valor) ? etiquetaSocioPrestamo(seleccionado) : '#' + valor
    : 'Selecciona un socio…';

  return (
    <div className="w-full">
      <button type="button" aria-label="Seleccionar socio" aria-expanded={abierto}
        disabled={disabled || socioFijo}
        onClick={() => {
          setAbierto(!abierto);
          setBusqueda('');
          setPagina(0);
          setFilas([]);
          setHayMas(false);
          setError('');
          setCargando(!abierto);
        }}
        className="flex w-full items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left disabled:bg-slate-100">
        <span className="min-w-0 break-words">{etiqueta}</span>
        <span aria-hidden="true">{abierto ? '▴' : '▾'}</span>
      </button>
      {abierto && !disabled && !socioFijo && (
        <div className="mt-2 rounded-lg border bg-white p-3 shadow-sm">
          <input type="search" autoFocus aria-label="Buscar socio por nombre o número"
            placeholder="Buscar por nombre, apellidos o número de socio"
            value={busqueda} maxLength={100}
            onChange={(e) => {
              setBusqueda(e.target.value); setPagina(0); setFilas([]);
              setHayMas(false); setCargando(true); setError('');
            }}
            className="w-full rounded-lg border px-3 py-2 text-sm" />
          <div className="mt-2 max-h-64 overflow-y-auto" aria-live="polite">
            {cargando && <p className="p-3 text-sm text-slate-500">Buscando socios...</p>}
            {error && <p className="p-3 text-sm text-red-700">{error}</p>}
            {!cargando && !error && !filas.length && <p className="p-3 text-sm text-slate-500">No se encontraron socios.</p>}
            {!cargando && filas.map((socio) => (
              <button key={socio.id_socio} type="button"
                onClick={() => { setSeleccionado(socio); setAbierto(false); onChange(String(socio.id_socio)); }}
                className={'block w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-indigo-50 ' +
                  (String(valor) === String(socio.id_socio) ? 'bg-indigo-50 font-semibold text-indigo-800' : 'text-slate-800')}>
                {etiquetaSocioPrestamo(socio)}
              </button>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t pt-2">
            <button type="button" disabled={pagina === 0 || cargando} onClick={() => { setCargando(true); setFilas([]); setPagina((p) => p - 1); }}
              className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40">Anterior</button>
            <span className="text-xs text-slate-500">{filas.length ? (pagina * TAMANO_PAGINA_SOCIOS_PRESTAMO + 1) + '–' +
              (pagina * TAMANO_PAGINA_SOCIOS_PRESTAMO + filas.length) : '20 por página'}</span>
            <button type="button" disabled={!hayMas || cargando} onClick={() => { setCargando(true); setFilas([]); setPagina((p) => p + 1); }}
              className="rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40">Siguiente</button>
          </div>
        </div>
      )}
    </div>
  );
};

// Máscara de moneda de Ahorros: importe interno sin símbolos ni comas.
const formatearMontoCaptura = (valor) => {
  if (valor === '' || valor == null) return '';
  let texto = String(valor);
  if (/^-?\d+\.\d{3,}$/.test(texto)) {
    const numero = Number(texto);
    if (!Number.isFinite(numero)) return '';
    texto = numero.toFixed(2);
  }
  if (!/^-?\d+(?:\.\d{0,2})?$/.test(texto)) return '';
  const [entero, decimal = ''] = texto.split('.');
  return (entero.startsWith('-') ? '-$' : '$') +
    entero.replace(/^-/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + decimal.padEnd(2, '0');
};

const interpretarMontoCaptura = (entrada, cursor) => {
  const texto = entrada.replace(/[$,\s]/g, '');
  if (!texto) return { valor: '', cursor: 0 };
  if (!/^\d*\.?\d*$/.test(texto)) return null;
  const [entero, decimales = ''] = texto.split('.');
  if (!entero && !/[1-9]/.test(decimales)) {
    return { valor: '', cursor: 0 };
  }
  const pesos = (entero || '0').replace(/^0+(?=\d)/, '');
  // Límite de seguridad de representación numérica exacta en centavos.
  if (pesos.length > 13) return null;
  const valor = pesos + '.' + decimales.slice(0, 2).padEnd(2, '0');
  const formato = formatearMontoCaptura(valor);
  const puntoEntrada = entrada.indexOf('.');
  const puntoFormato = formato.indexOf('.');
  if (puntoEntrada !== -1 && cursor > puntoEntrada) {
    const nCentavos = entrada.slice(puntoEntrada + 1, cursor).replace(/\D/g, '').length;
    return { valor, cursor: puntoFormato + 1 + Math.min(2, nCentavos) };
  }
  const digitosDerecha = entrada.slice(cursor, puntoEntrada === -1 ? undefined : puntoEntrada).replace(/\D/g, '').length;
  let posicion = puntoFormato;
  let pendientes = digitosDerecha;
  while (pendientes > 0 && posicion > 1) {
    posicion--;
    if (/\d/.test(formato[posicion])) pendientes--;
  }
  return { valor, cursor: posicion };
};

// Tasa de interes expresada en puntos base enteros (4.00% = 400).
// No se redondea una captura con mas de dos decimales: se exige corregirla.
const tasaPuntosBase = (valor) => {
  const texto = String(valor ?? '').trim().replace(',', '.');
  if (!/^(?:\d{1,3}(?:\.\d{0,2})?|\.\d{1,2})$/.test(texto)) return null;
  const [entera, decimal = ''] = texto.split('.');
  return Number(entera || '0') * 100 + Number((decimal + '00').slice(0, 2));
};
const tasaTexto = (puntos) => puntos == null ? '—' : (puntos / 100).toFixed(2);
const ajustarTasa = (valor, delta) => {
  const actual = tasaPuntosBase(valor);
  if (actual == null && String(valor ?? '').trim() !== '') return valor;
  return tasaTexto(Math.min(99999, Math.max(0, (actual ?? 0) + delta)));
};

// El campo de texto no tiene spinbutton: scroll, flechas del teclado y
// gestos de la pagina no cambian una tasa porcentual accidentalmente.
const CampoTasaPrestamo = ({ valor, onChange, className }) => (
  <input
    type="text"
    inputMode="decimal"
    autoComplete="off"
    aria-label="Interés por periodo (%)"
    placeholder="4.00"
    value={valor ?? ''}
    className={className}
    onChange={(e) => onChange(e.target.value.replace(',', '.'))}
    onBlur={(e) => {
      const puntos = tasaPuntosBase(e.target.value);
      if (puntos !== null) onChange(tasaTexto(puntos));
    }}
  />
);

// La verificacion se realiza contra la fila persistida, no contra el estado
// del formulario. Si no se puede verificar, no se anuncia un alta correcta.
const verificarTasaPersistida = async (id, puntosEsperados) => {
  try {
    const r = await fetch(
      `${SUPABASE_URL}/rest/v1/prestamos?id_prestamo=eq.${encodeURIComponent(id)}&select=interes,motor_financiero_version`,
      { headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
    );
    if (!r.ok) return 'No se pudo verificar la tasa guardada del préstamo #' + id + '.';
    const filas = await r.json();
    if (!Array.isArray(filas) || filas.length !== 1) return 'No se encontró el préstamo #' + id + ' para verificar la tasa.';
    const puntosGuardados = tasaPuntosBase(filas[0].interes);
    if (puntosGuardados !== puntosEsperados || Number(filas[0].motor_financiero_version) !== 1) {
      return 'Préstamo #' + id + ': tasa confirmada ' + tasaTexto(puntosEsperados) + '%, tasa registrada ' + tasaTexto(puntosGuardados) + '% (motor versión ' + String(filas[0].motor_financiero_version ?? 'desconocida') + ').';
    }
    return '';
  } catch {
    return 'No se pudo verificar la tasa guardada del préstamo #' + id + '.';
  }
};

const CampoMontoPrestamo = ({ valor, onChange, className, placeholder = "$0.00" }) => {
  const inputRef = useRef(null);
  const caretRef = useRef(null);
  const display = formatearMontoCaptura(valor);
  useLayoutEffect(() => {
    if (caretRef.current != null && inputRef.current === document.activeElement) {
      inputRef.current.setSelectionRange(caretRef.current, caretRef.current);
    }
    caretRef.current = null;
  });
  const actualizar = (resultado) => {
    if (!resultado) {
      if (inputRef.current) inputRef.current.value = display;
      return;
    }
    caretRef.current = resultado.cursor;
    onChange(resultado.valor);
    // También reposicionar cuando el valor no cambió (por ejemplo, borrar una coma).
    if (resultado.valor === String(valor ?? '') && inputRef.current) {
      inputRef.current.value = display;
      inputRef.current.setSelectionRange(resultado.cursor, resultado.cursor);
    }
  };
  return (
    <input ref={inputRef} type="text" inputMode="decimal" value={display}
      autoComplete="off"
      placeholder={placeholder}
      onFocus={(e) => {
        const el = e.currentTarget;
        const punto = display.indexOf('.');
        if (punto >= 0 && el.selectionStart === display.length && el.selectionEnd === display.length) {
          el.setSelectionRange(punto, punto);
        }
      }}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        if (e.key === '.' && display && el.selectionStart === el.selectionEnd) {
          e.preventDefault();
          const punto = display.indexOf('.') + 1;
          el.setSelectionRange(punto, punto + 2);
        } else if (e.key === 'Backspace' && el.selectionStart === el.selectionEnd &&
          display[el.selectionStart - 1] === '.') {
          e.preventDefault(); el.setSelectionRange(el.selectionStart - 1, el.selectionStart - 1);
        } else if (e.key === 'Delete' && el.selectionStart === el.selectionEnd &&
          display[el.selectionStart] === '.') {
          e.preventDefault(); el.setSelectionRange(el.selectionStart + 1, el.selectionStart + 1);
        }
      }}
      onChange={(e) => {
        const entrada = e.target.value;
        const cursor = e.target.selectionStart ?? entrada.length;
        // Teclados móviles pueden insertar el punto antes del que ya muestra la máscara.
        if (entrada.split('.').length === 3 && display.includes('.')) {
          const nuevoPunto = display.indexOf('.') + 1;
          e.target.value = display;
          e.target.setSelectionRange(nuevoPunto, nuevoPunto + 2);
          return;
        }
        actualizar(interpretarMontoCaptura(entrada, cursor));
      }}
      onPaste={(e) => {
        const texto = e.clipboardData.getData('text').trim();
        const a = e.currentTarget.selectionStart ?? 0;
        const b = e.currentTarget.selectionEnd ?? a;
        if (!/^(?:\$\s*)?(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{0,2})?$/.test(texto)) {
          e.preventDefault();
          return;
        }
        // Un importe completo pegado sustituye los ceros/formato previos.
        if (texto.includes('$') || texto.includes('.') || texto.includes(',') || a === 0 && b === display.length || !display) {
          e.preventDefault();
          const resultado = interpretarMontoCaptura(texto, texto.length);
          if (resultado) {
            const formatted = formatearMontoCaptura(resultado.valor);
            actualizar({ ...resultado, cursor: formatted.indexOf('.') < 0 ? 0 : formatted.indexOf('.') });
          }
        }
      }}
      className={className + ' tabular-nums'}
    />
  );
};

const PrestamosModule = ({ idSocio }) => {
  const [prestamosList, setPrestamosList] = useState([]);
  const [sociosList, setSociosList] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [totalSociosConPrestamo, setTotalSociosConPrestamo] = useState(0);
  const [totalDineroPrestado, setTotalDineroPrestado] = useState(0);

  const [showAddPrestamoModal, setShowAddPrestamoModal] = useState(false);
  const [showConfirmPrestamoModal, setShowConfirmPrestamoModal] = useState(false);
  const [tasaConfirmada, setTasaConfirmada] = useState(null);
  const terminosConfirmadosRef = useRef(null);
  const [previsualizandoCorrida, setPrevisualizandoCorrida] = useState(false);
  const [errorVistaCorrida, setErrorVistaCorrida] = useState('');
  const [toastMessage, setToastMessage] = useState('');

  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [sociosConPrestamosActivos, setSociosConPrestamosActivos] = useState([]);

  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [compPrestamo,setCompPrestamo]=useState(false);
  const [selectedPrestamo, setSelectedPrestamo] = useState(null);
  const [historialPagosPrestamo, setHistorialPagosPrestamo] = useState([]);

// ================= EXPEDIENTE DEL PRÉSTAMO =================
const [showExpedientePrestamo, setShowExpedientePrestamo] =
  useState(false);

const [expedientePrestamo, setExpedientePrestamo] =
  useState(null);

const [evaluacionExpediente, setEvaluacionExpediente] =
  useState(null);

const [avalExpediente, setAvalExpediente] =
  useState(null);

const [garantiasExpediente, setGarantiasExpediente] =
  useState([]);

const [abriendoDocumento, setAbriendoDocumento] =
  useState('');

const [previewDocumentoPrestamo, setPreviewDocumentoPrestamo] =
  useState(null);

const [isMobilePrestamos, setIsMobilePrestamos] =
  useState(window.innerWidth < 768);
  
const [loadingExpediente, setLoadingExpediente] =
  useState(false);
  
  const [showPrestamoHistorial, setShowPrestamoHistorial] = useState(false);
  const [selectedSocioForHistorial, setSelectedSocioForHistorial] = useState(null);
  const [socioPrestamos, setSocioPrestamos] = useState([]);
  const [showEditPrestamosModal, setShowEditPrestamosModal] = useState(false);

  // ================= CANCELACIÓN SEGURA DE PRÉSTAMO =================

const [showCancelarPrestamoModal, setShowCancelarPrestamoModal] =
  useState(false);

const [prestamoCancelarTarget, setPrestamoCancelarTarget] =
  useState(null);

const [pinCancelarPrestamo, setPinCancelarPrestamo] =
  useState('');

const [motivoCancelarPrestamo, setMotivoCancelarPrestamo] =
  useState('');

const [cancelandoPrestamo, setCancelandoPrestamo] =
  useState(false);

const [errorCancelarPrestamo, setErrorCancelarPrestamo] =
  useState('');

  // ================= MODIFICACIÓN SEGURA DE CORRIDA =================

const [showModificarCorridaModal, setShowModificarCorridaModal] =
  useState(false);

const [prestamoModificarTarget, setPrestamoModificarTarget] =
  useState(null);

const [corridaEditada, setCorridaEditada] =
  useState({
    monto_solicitado: '',
    numero_plazos: '',
    tipo_plazo: 'mensual',
    interes: '',
  });

const [pinModificarCorrida, setPinModificarCorrida] =
  useState('');

const [motivoModificarCorrida, setMotivoModificarCorrida] =
  useState('');

const [modificandoCorrida, setModificandoCorrida] =
  useState(false);

const [errorModificarCorrida, setErrorModificarCorrida] =
  useState('');
  
// Pago desde el historial del préstamo
const [showPagoPrestamoModal, setShowPagoPrestamoModal] =
  useState(false);

const guardandoPagoDistribucionRef = useRef(false);
const [showConfirmPagoPrestamo, setShowConfirmPagoPrestamo] =
  useState(false);

const [pagoPrestamoTarget, setPagoPrestamoTarget] =
  useState(null);

const [montoPagoPrestamo, setMontoPagoPrestamo] =
  useState('');

const [formaPagoPrestamo, setFormaPagoPrestamo] =
  useState('');

const [formaPagoPrestamoError, setFormaPagoPrestamoError] =
  useState('');

const [notaPagoPrestamo, setNotaPagoPrestamo] =
  useState('');

const [multaHojaPrestamo, setMultaHojaPrestamo] =
  useState('no');

const [montoMultaPrestamo, setMontoMultaPrestamo] =
  useState('');

const [guardandoPagoPrestamo, setGuardandoPagoPrestamo] =
  useState(false);
  
  const [submitting, setSubmitting] = useState(false);

  // ================= DATOS HEREDADOS DE PRÉSTAMO ANTERIOR =================
const [cargandoDatosPrevios, setCargandoDatosPrevios] = useState(false);

const [prestamoBaseAnterior, setPrestamoBaseAnterior] = useState(null);

const [documentosAnteriores, setDocumentosAnteriores] = useState(documentosPreviosVacios);
const [reemplazosDocumentos, setReemplazosDocumentos] = useState(reemplazosDocumentosVacios);
const cargaPrestamoAnteriorRef = useRef(0);
const cargandoSociosConsultaRef = useRef(false);

 // ================= USUARIO ACTUAL / AUDITORÍA =================
const currentUser = (() => {
  try {
    return JSON.parse(localStorage.getItem('currentUser')) || {};
  } catch (error) {
    console.error('No se pudo leer currentUser:', error);
    return {};
  }
})();

const currentUserId = currentUser?.id || null;
const currentUserName = currentUser?.name || 'USUARIO DESCONOCIDO';
const currentUserRole = currentUser?.role || '';
const responsablePagoPrestamo = useResponsablesMovimientos('pago', currentUserRole === 'admin' && showDetailsModal ? historialPagosPrestamo.filter(p => String(p.estatus || '').toLowerCase() === 'pagado').map(p => p.id_pago) : []);

 const [newPrestamo, setNewPrestamo] = useState({
  id_socio: '',

  // ================= DATOS LABORALES =================
  tipo_fuente_ingreso: '',

  // EMPLEADO
  empleado_nombre_empresa: '',

  empleado_empresa_calle: '',
  empleado_empresa_numero: '',
  empleado_empresa_edificio: '',
  empleado_empresa_colonia: '',
  empleado_empresa_estado: '',
  empleado_empresa_pais: '',
  empleado_empresa_municipio: '',
  empleado_empresa_cp: '',
  empleado_empresa_entre_calles: '',
  empleado_empresa_referencias: '',

  empleado_ocupacion: '',
  empleado_tiempo_anios: '',
  empleado_tiempo_meses: '',
  empleado_tipo_contrato: '',
  empleado_ingreso_mensual_neto: '',
  empleado_comprueba_ingresos: '',
  empleado_tipo_comprobante: '',

  // NEGOCIO PROPIO
  negocio_tipo: '',
  negocio_tiempo_anios: '',
  negocio_tiempo_meses: '',

  negocio_calle: '',
  negocio_numero: '',
  negocio_edificio: '',
  negocio_colonia: '',
  negocio_estado: '',
  negocio_pais: '',
  negocio_municipio: '',
  negocio_cp: '',
  negocio_entre_calles: '',
  negocio_referencias: '',

  negocio_formal: '',
  negocio_num_empleados: '',
  negocio_gastos_mensuales: '',
  negocio_utilidad_aproximada: '',

  // ================= PRÉSTAMO =================
  monto_solicitado: '',
  numero_plazos: '',
  tipo_plazo: 'mensual',
  interes: '',
  fecha_solicitud: ''
});

// ================= EVALUACIÓN CREDITICIA =================
const [evaluacionCrediticia, setEvaluacionCrediticia] = useState({
  capacidad_pago_periodicidad: '',
  capacidad_pago_monto: '',

  destino_dinero: '',
  uso_generara_ingresos: '',
  tiempo_recuperacion: '',
  riesgo_si_no_funciona: '',

  otros_ingresos: '',
  accion_si_no_puede_pagar: '',
  accion_si_sin_ingresos_mes: '',
  accion_emergencia_fuerte: '',

  fuente_pago_prestamo: '',

  cuenta_con_aval: false,

  tiene_redes_sociales: '',
  redes_sociales_detalle: '',

  tiene_automovil: '',
  tiene_propiedades: '',

  garantia_declarada: '',
});


// ================= AVAL =================
const [avalPrestamo, setAvalPrestamo] = useState({
  nombre: '',
  edad: '',
  celular: '',
  ocupacion: '',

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

  tiene_redes_sociales: '',
  redes_sociales_detalle: '',
});

// ================= GARANTÍAS DEL PRÉSTAMO =================
const [garantiasPrestamo, setGarantiasPrestamo] = useState({
  propiedad_pertenece_a: 'SOLICITANTE',
  vehiculo_pertenece_a: 'SOLICITANTE',
  otro_pertenece_a: 'SOLICITANTE',

  propiedad_calle: '',
  propiedad_numero: '',
  propiedad_edificio: '',
  propiedad_colonia: '',
  propiedad_estado: '',
  propiedad_pais: '',
  propiedad_municipio: '',
  propiedad_cp: '',
  propiedad_entre_calles: '',
  propiedad_referencias: '',
  propiedad_tipo: '',
  propiedad_valor_estimado: '',
  propiedad_documentacion: '',
  propiedad_gravamenes: '',

  vehiculo_marca: '',
  vehiculo_modelo: '',
  vehiculo_anio: '',
  vehiculo_valor_estimado: '',
  vehiculo_documentacion: '',
  vehiculo_gravamenes: '',

  tiene_otro_activo: '',
  otro_tipo: '',
  otro_descripcion: '',
  otro_valor_estimado: '',
});

// ================= ARCHIVOS AVAL / GARANTÍAS =================
const [archivoComprobanteIngreso, setArchivoComprobanteIngreso] = useState(null);
// Una nueva selección o un cambio de tipo nunca hereda el archivo de otro préstamo/socio.
useEffect(() => {
  setArchivoComprobanteIngreso(null);
}, [newPrestamo.id_socio, newPrestamo.tipo_fuente_ingreso, newPrestamo.empleado_comprueba_ingresos, newPrestamo.empleado_tipo_comprobante]);

const [archivoIdentificacionAval, setArchivoIdentificacionAval] =
  useState(null);

const [archivoDocumentoPropiedad, setArchivoDocumentoPropiedad] =
  useState(null);

  const [archivoDocumentoVehiculo, setArchivoDocumentoVehiculo] =
  useState(null);

  // ================= ERRORES FORMULARIO =================
  const [erroresFormulario, setErroresFormulario] = useState({});
  const documentosReutilizables = calcularDocumentosReutilizables(
    documentosAnteriores, reemplazosDocumentos, newPrestamo.id_socio,
    evaluacionCrediticia, avalPrestamo, garantiasPrestamo
  );

  const validarArchivoPrestamo = (file) => {
  if (!file) {
    return 'Debe seleccionar un archivo.';
  }

  const tiposPermitidos = [
    'application/pdf',
    'image/jpeg',
    'image/png',
  ];

  if (!tiposPermitidos.includes(file.type)) {
    return 'Solo se permiten archivos PDF, JPG o PNG.';
  }

  const maxSize = 10 * 1024 * 1024;

  if (file.size > maxSize) {
    return 'El archivo supera el tamaño máximo permitido de 10 MB.';
  }

  return '';
};
  
  const [pagoPeriodo, setPagoPeriodo] = useState(0);
  const [abonoCapitalPeriodo, setAbonoCapitalPeriodo] = useState(0);
  const [interesPeriodoEstimado, setInteresPeriodoEstimado] = useState(0);

  useEffect(() => {
    fetchGlobalPrestamoStats();
    if (!idSocio) fetchAllSociosConPrestamoActivo();
    else fetchPrestamosForUser(idSocio);
  }, [idSocio]);

  useEffect(() => {
  const handleResize = () => {
    setIsMobilePrestamos(window.innerWidth < 768);
  };

  window.addEventListener('resize', handleResize);

  return () => {
    window.removeEventListener('resize', handleResize);
  };
}, []);

  // --- Utils ---
  const formatCurrency = (value) =>
    new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(value || 0);

  const formatFechaSolo = (fecha) => {
  if (!fecha) return '—';

  const soloFecha = String(fecha).slice(0, 10);
  const partes = soloFecha.split('-');

  if (partes.length !== 3) {
    return fecha;
  }

  const [anio, mes, dia] = partes;

  return `${dia}/${mes}/${anio}`;
};

const formatFechaHoraSolicitud = (fechaHora, fechaFallback = null) => {
  if (!fechaHora) {
    return fechaFallback
      ? formatFechaSolo(fechaFallback)
      : '—';
  }

  const fecha = new Date(fechaHora);

  if (Number.isNaN(fecha.getTime())) {
    return fechaFallback
      ? formatFechaSolo(fechaFallback)
      : '—';
  }

  const partesFecha = new Intl.DateTimeFormat('es-MX', {
    timeZone: 'America/Mexico_City',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).formatToParts(fecha);

  const obtener = (tipo) =>
    partesFecha.find((p) => p.type === tipo)?.value || '';

  const diaSemana = obtener('weekday');
  const dia = obtener('day');
  const mes = obtener('month');
  const anio = obtener('year');

  const hora = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
    .format(fecha)
    .toLowerCase();

  const diaSemanaCapitalizado =
    diaSemana.charAt(0).toUpperCase() +
    diaSemana.slice(1);

  return `${diaSemanaCapitalizado} ${dia} de ${mes} del ${anio} a las ${hora}`;
};
  
  const calcularPagoRequerido = (monto, tasaPctPorPeriodo, nPlazos) => {
    const P = Number(monto) || 0;
    const i = (Number(tasaPctPorPeriodo) || 0) / 100;
    const n = Number(nPlazos) || 0;
    if (P <= 0 || n <= 0) return 0;
    if (i <= 0) return P / n; // sin interés
    return (P * i) / (1 - Math.pow(1 + i, -n));
  };

  // Normaliza string fecha a YYYY-MM-DD para Supabase
 const toISODate = (val) => {
   const now = new Date();
now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  if (!val) {
  const hoy = now;
    const y = hoy.getFullYear();
    const m = String(hoy.getMonth() + 1).padStart(2, '0');
    const d = String(hoy.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(val)) return val;

  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(val)) {
    const [d, m, y] = val.split('/').map(n => parseInt(n, 10));
    const dt = new Date(y, m - 1, d);
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${dt.getFullYear()}-${mm}-${dd}`;
  }

  const dt = new Date(val);
  if (!isNaN(dt.getTime())) {
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  const hoy = now;
  const y = hoy.getFullYear();
  const m = String(hoy.getMonth() + 1).padStart(2, '0');
  const d = String(hoy.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addPeriod = (dateISO, tipo, k) => {
  const d = new Date(`${dateISO}T00:00:00`);

  if (tipo === 'semanal') d.setDate(d.getDate() + 7 * k);
  else if (tipo === 'quincenal') d.setDate(d.getDate() + 14 * k);
  else d.setMonth(d.getMonth() + k);

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');

  return `${y}-${m}-${day}`;
};

const localPlainDateTime = () => {
  const d = new Date();

  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  const sec = String(d.getSeconds()).padStart(2, '0');

  return `${y}-${m}-${day}T${h}:${min}:${sec}`;
};
  
  // --- RLS helper: marcar liquidado si corresponde ---
  const checkAndMarkLiquidado = async (id_prestamo) => {
    try {
      const totalResp = await fetch(
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${id_prestamo}&clase_pago=eq.cuota&select=count`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' } }
      );
      const totalRange = totalResp.headers.get('content-range') || '0/0';
      const totalPagos = parseInt(totalRange.split('/')[1], 10) || 0;

      const pagadosResp = await fetch(
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${id_prestamo}&estatus=eq.pagado&clase_pago=eq.cuota&select=count`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' } }
      );
      const pagadosRange = pagadosResp.headers.get('content-range') || '0/0';
      const pagosPagados = parseInt(pagadosRange.split('/')[1], 10) || 0;

      if (totalPagos > 0 && pagosPagados === totalPagos) {
        const patchResp = await fetch(
          `${SUPABASE_URL}/rest/v1/prestamos?id_prestamo=eq.${id_prestamo}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: 'return=representation' },
            body: JSON.stringify({ estatus: 'LIQUIDADO' })
          }
        );
        if (patchResp.ok) {
          setPrestamosList(prev => prev.map(p => p.id_prestamo === id_prestamo ? { ...p, estatus: 'LIQUIDADO' } : p));
        }
      }
    } catch (e) {
      console.error('checkAndMarkLiquidado error:', e);
    }
  };

  // --- Fetches ---
  const fetchGlobalPrestamoStats = async () => {
    try {
      const sociosConPrestamoResponse = await fetch(
  `${SUPABASE_URL}/rest/v1/prestamos?select=id_socio&eliminado=eq.false`,
  {
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
  }
);
      const sociosConPrestamoData = await sociosConPrestamoResponse.json();
      const uniqueSociosIds = new Set(sociosConPrestamoData.map((item) => item.id_socio));
      setTotalSociosConPrestamo(uniqueSociosIds.size);

      const sumPrestamosResp = await fetch(
       `${SUPABASE_URL}/rest/v1/prestamos?select=monto_solicitado&eliminado=eq.false`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const prestamosRows = await sumPrestamosResp.json();
      const totalPrestado = prestamosRows.reduce((s, x) => s + (parseFloat(x.monto_solicitado) || 0), 0);

      const sumCapitalResp = await fetch(
        `${SUPABASE_URL}/rest/v1/pagos_prestamos?select=capital_pagado&capital_pagado=not.is.null`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      const capitalRows = await sumCapitalResp.json();
      const totalCapitalPagado = capitalRows.reduce((s, x) => s + (parseFloat(x.capital_pagado) || 0), 0);

      const netoAdeudado = Math.max(0, totalPrestado - totalCapitalPagado);
      setTotalDineroPrestado(netoAdeudado);
    } catch (err) {
      console.error('Error KPIs préstamos:', err);
      setTotalSociosConPrestamo(0);
      setTotalDineroPrestado(0);
    }
  };

  const fetchPrestamosForUser = async (socioId) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
       `${SUPABASE_URL}/rest/v1/prestamos?id_socio=eq.${socioId}&eliminado=eq.false&select=*`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (!response.ok) throw new Error('Error al cargar préstamos del socio');
      const data = await response.json();
      const filas = await leerFilasSaldoPrestamos(fetch, SUPABASE_URL, {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`}, data);
      setPrestamosList(agruparSaldosPrestamos(data, filas));
      await Promise.all((data || []).map(p => checkAndMarkLiquidado(p.id_prestamo)));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const fetchSocios = async () => {
    if (cargandoSociosConsultaRef.current || sociosList !== null) return;
    cargandoSociosConsultaRef.current = true;
    try {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/socios?select=id_socio,nombre,apellido_paterno,apellido_materno`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (!response.ok) throw new Error('Error al cargar socios');
      const data = await response.json();
      setSociosList(data);
    } catch (err) {
      console.error('Error al cargar socios:', err);
    } finally {
      cargandoSociosConsultaRef.current = false;
    }
  };

  const fetchAllSociosConPrestamoActivo = async () => {
    setLoading(true);
    setError(null);
    try {
      const prestamosActivosResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/prestamos?select=id_socio&estatus=eq.activo&eliminado=eq.false`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (!prestamosActivosResponse.ok) throw new Error('Error al cargar préstamos activos');
      const prestamosActivosData = await prestamosActivosResponse.json();
      const uniqueSocioIds = [...new Set(prestamosActivosData.map((item) => item.id_socio))];

      if (uniqueSocioIds.length === 0) {
        setSociosConPrestamosActivos([]);
        setLoading(false);
        return;
      }

      const sociosResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/socios?id_socio=in.(${uniqueSocioIds.join(',')})&select=id_socio,nombre,apellido_paterno,apellido_materno`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (!sociosResponse.ok) throw new Error('Error al cargar detalles de socios');
      const sociosData = await sociosResponse.json();
      setSociosConPrestamosActivos(sociosData);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // --- Navegación/acciones ---
  const handleVerHistorialPrestamosSocio = async (socio) => {
    setSelectedSocioForHistorial(socio);
    setShowEditPrestamosModal(false);
    setShowPrestamoHistorial(true);
    setLoading(true);
    setError(null);
    try {
      const headers = {apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`};
      const data = (await leerPrestamosSaldoSocio(fetch, SUPABASE_URL, headers, socio.id_socio, true))
        .sort((a,b) => String(b.fecha_solicitud || '').localeCompare(String(a.fecha_solicitud || '')) || Number(b.id_prestamo)-Number(a.id_prestamo));
      const filas = await leerFilasSaldoPrestamos(fetch, SUPABASE_URL, headers, data);
      const prestamosConEstado = agruparSaldosPrestamos(data, filas).map(p => ({...p, isPaid:p.cuotasSaldadas}));

      setSocioPrestamos(prestamosConEstado);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEditarPrestamosSocio = async (socio) => {
    setSelectedSocioForHistorial(socio);
    setShowPrestamoHistorial(false);
    setShowEditPrestamosModal(true);
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(
      `${SUPABASE_URL}/rest/v1/prestamos?id_socio=eq.${socio.id_socio}&eliminado=eq.false&order=fecha_solicitud.desc&select=id_prestamo,numero_prestamo_socio,monto_solicitado,fecha_solicitud,fecha_hora_solicitud,numero_plazos,tipo_plazo,interes,estatus`,
        { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}` } }
      );
      if (!response.ok) throw new Error('Error al cargar préstamos para edición');

      const data = await response.json();
      const prestamosConEstadoYHabilitacion = await Promise.all(
        data.map(async (prestamo) => {
          const pagosRealizadosResponse = await fetch(
            `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${prestamo.id_prestamo}&monto_pagado=gt.0&select=count`,
            { headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, Prefer: 'count=exact', Range: '0-0', 'Range-Unit': 'items' } }
          );
          const range = pagosRealizadosResponse.headers.get('content-range') || '0/0';
          const pagosRealizadosCount = parseInt(range.split('/')[1], 10) || 0;

          const fechaSolicitud = new Date(prestamo.fecha_solicitud);
          const now = new Date();
          const diffTime = Math.abs(now.getTime() - fechaSolicitud.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

         const puedeModificar =
  pagosRealizadosCount === 0 &&
  diffDays <= 7;

return {
  ...prestamo,
  canDelete: puedeModificar,
  canEdit: puedeModificar,
  pagosRealizadosCount,
  diffDays,
};
        })
      );
      setSocioPrestamos(prestamosConEstadoYHabilitacion);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerDetallesPrestamo = async (prestamo) => {
    setSelectedPrestamo({...prestamo,saldoActual:null});
    setHistorialPagosPrestamo([]);
    setSocioPrestamos(prev => prev.map(p => String(p.id_prestamo) === String(prestamo.id_prestamo) ? {...p,saldoActual:null} : p));
    setPrestamosList(prev => prev.map(p => String(p.id_prestamo) === String(prestamo.id_prestamo) ? {...p,saldoActual:null} : p));
    setShowDetailsModal(true);
    setLoading(true);
    setError(null);
    try {
      const headers = {apikey:SUPABASE_ANON_KEY,Authorization:`Bearer ${SUPABASE_ANON_KEY}`};
      const [data, metaRes] = await Promise.all([
        leerPagosCompletos(fetch,
          `${SUPABASE_URL}/rest/v1/pagos_prestamos?id_prestamo=eq.${prestamo.id_prestamo}&select=id_pago,id_prestamo,numero_pago,clase_pago,interes_programado,compensacion_id,fecha_programada,monto_pago,fecha_pago,fecha_hora_pago,monto_pagado,interes_pagado,capital_pagado,estatus,forma_pago,nota`, headers),
        fetch(`${SUPABASE_URL}/rest/v1/prestamos?id_prestamo=eq.${prestamo.id_prestamo}&select=${CAMPOS_PRESTAMO_SALDO}`, {headers,cache:'no-store'})
      ]);
      if (!metaRes.ok) throw new Error('No se pudo actualizar el saldo del préstamo.');
      const meta = (await metaRes.json())?.[0];
      if (!meta || String(meta.id_prestamo) !== String(prestamo.id_prestamo)) throw new Error('No se encontró el préstamo.');
      const pagos = await cargarFoliosPagos(data.sort((a,b)=>String(a.fecha_programada).localeCompare(String(b.fecha_programada))||Number(a.id_pago)-Number(b.id_pago)));
      const saldoActual = calcularSaldoActual(meta, pagos);
      const actualizado = {...meta, saldoActual, isPaid: saldoActual.estado === 'ok' && saldoActual.total === 0};
      setSelectedPrestamo(prev => String(prev?.id_prestamo) === String(meta.id_prestamo) ? {...prev,...actualizado} : prev);
      setSocioPrestamos(prev => prev.map(p => String(p.id_prestamo) === String(meta.id_prestamo) ? {...p,...actualizado} : p));
      setPrestamosList(prev => prev.map(p => String(p.id_prestamo) === String(meta.id_prestamo) ? {...p,...actualizado} : p));
      setHistorialPagosPrestamo(pagos);
      await checkAndMarkLiquidado(prestamo.id_prestamo);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  // ======================================================
// ============== VER EXPEDIENTE PRÉSTAMO ==============
// ======================================================

const handleVerExpedientePrestamo = async (prestamo) => {
  if (!prestamo?.id_prestamo) {
    alert('No se encontró el ID del préstamo.');
    return;
  }

  setLoadingExpediente(true);

  setExpedientePrestamo(null);
  setEvaluacionExpediente(null);
  setAvalExpediente(null);
  setGarantiasExpediente([]);

  try {
    const idPrestamo = prestamo.id_prestamo;

    // ================= PRÉSTAMO COMPLETO =================
    const prestamoResp = await fetch(
      `${SUPABASE_URL}/rest/v1/prestamos?id_prestamo=eq.${idPrestamo}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!prestamoResp.ok) {
      const detalle = await prestamoResp.text();

      throw new Error(
        `No se pudo cargar el préstamo. Detalle: ${detalle}`
      );
    }

    const prestamoData = await prestamoResp.json();


    // ================= EVALUACIÓN CREDITICIA =================
    const evaluacionResp = await fetch(
      `${SUPABASE_URL}/rest/v1/evaluaciones_crediticias?id_prestamo=eq.${idPrestamo}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!evaluacionResp.ok) {
      const detalle = await evaluacionResp.text();

      throw new Error(
        `No se pudo cargar la evaluación crediticia. Detalle: ${detalle}`
      );
    }

    const evaluacionData =
      await evaluacionResp.json();


    // ================= AVAL =================
    const avalResp = await fetch(
      `${SUPABASE_URL}/rest/v1/avales_prestamos?id_prestamo=eq.${idPrestamo}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!avalResp.ok) {
      const detalle = await avalResp.text();

      throw new Error(
        `No se pudo cargar el aval. Detalle: ${detalle}`
      );
    }

    const avalData =
      await avalResp.json();


    // ================= GARANTÍAS =================
    const garantiasResp = await fetch(
      `${SUPABASE_URL}/rest/v1/garantias_prestamos?id_prestamo=eq.${idPrestamo}&order=id_garantia.asc&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!garantiasResp.ok) {
      const detalle = await garantiasResp.text();

      throw new Error(
        `No se pudieron cargar las garantías. Detalle: ${detalle}`
      );
    }

    const garantiasData =
      await garantiasResp.json();


    // ================= GUARDAR EN ESTADOS =================

    setExpedientePrestamo(
      prestamoData?.[0] || prestamo
    );

    setEvaluacionExpediente(
      evaluacionData?.[0] || null
    );

    setAvalExpediente(
      avalData?.[0] || null
    );

    setGarantiasExpediente(
      garantiasData || []
    );

    setShowExpedientePrestamo(true);

  } catch (err) {

    console.error(
      'ERROR CARGANDO EXPEDIENTE DEL PRÉSTAMO:',
      err
    );

    alert(
      err.message ||
        'No se pudo cargar el expediente del préstamo.'
    );

  } finally {

    setLoadingExpediente(false);

  }
};

// ======================================================
// ============== VER DOCUMENTO PRIVADO =================
// ======================================================

const handleVerDocumentoPrestamo = async (path) => {
  if (!path) {
    alert('No hay ningún documento adjunto.');
    return;
  }

  setAbriendoDocumento(path);

  try {

    // ======================================================
    // ===== PROTEGER RUTA CONTRA CARACTERES ESPECIALES =====
    // ======================================================

    const pathSeguro = String(path)
      .split('/')
      .map((segmento) => encodeURIComponent(segmento))
      .join('/');


    // ======================================================
    // ============ GENERAR URL FIRMADA PRIVADA =============
    // ======================================================

    const response = await fetch(
      `${SUPABASE_URL}/storage/v1/object/sign/documentos-prestamos/${pathSeguro}`,
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify({
          expiresIn: 300,
        }),

        cache: 'no-store',
      }
    );


    if (!response.ok) {

      const detalle = await response.text();

      throw new Error(
        `No se pudo abrir el documento. Detalle: ${detalle}`
      );

    }


    const data = await response.json();


    if (!data?.signedURL) {

      throw new Error(
        'Supabase no devolvió una URL válida para el documento.'
      );

    }


    const urlFirmada = data.signedURL.startsWith('http')
      ? data.signedURL
      : `${SUPABASE_URL}/storage/v1${data.signedURL}`;


    // ======================================================
    // =========== DETECTAR APP / WEBVIEW ANDROID ===========
    // ======================================================

    const userAgent =
      navigator.userAgent ||
      navigator.vendor ||
      '';

    const esAndroid =
      /Android/i.test(userAgent);

    const esWebView =
      /wv/i.test(userAgent) ||
      /Version\/[\d.]+.*Chrome\/[\d.]+.*Mobile/i.test(
        userAgent
      );


    // ======================================================
    // ================= ABRIR DOCUMENTO =====================
    // ======================================================

   // ======================================================
// =========== ABRIR SIN SALIR DEL EXPEDIENTE ===========
// ======================================================

const extension = String(path)
  .split('.')
  .pop()
  ?.toLowerCase();

const tipoDocumento =
  extension === 'pdf'
    ? 'pdf'
    : 'image';

if (isMobilePrestamos) {

  // En móvil NO navegamos fuera de la aplicación.
  // Mostramos el documento encima del expediente.
  setPreviewDocumentoPrestamo({
    type: tipoDocumento,
    url: urlFirmada,
  });

} else {

  // En escritorio conserva pestaña nueva.
  const nuevaVentana = window.open(
    urlFirmada,
    '_blank',
    'noopener,noreferrer'
  );

  if (!nuevaVentana) {
    alert(
      'El navegador bloqueó la apertura del documento. Habilite ventanas emergentes.'
    );
  }

}


  } catch (errorDocumento) {

    console.error(
      'ERROR ABRIENDO DOCUMENTO:',
      errorDocumento
    );

    alert(
      errorDocumento.message ||
        'No se pudo abrir el documento.'
    );

  } finally {

    setAbriendoDocumento('');

  }
};
  
const abrirPagoDesdePrestamo = (pago) => {
  if (
    String(pago?.estatus || '').toLowerCase() ===
    'pagado'
  ) {
    return;
  }

  setPagoPrestamoTarget(pago);
  setMontoPagoPrestamo(pago.monto_pago || '');
  setFormaPagoPrestamo('');
  setFormaPagoPrestamoError('');
  setNotaPagoPrestamo('');
  setMultaHojaPrestamo('no');
  setMontoMultaPrestamo('');
  setShowPagoPrestamoModal(true);
};

const validarPagoDesdePrestamo = () => {
  if (
    !montoPagoPrestamo ||
    Number(montoPagoPrestamo) <= 0
  ) {
    alert('Indique un monto válido.');
    return;
  }

  if (!formaPagoPrestamo) {
    setFormaPagoPrestamoError(
      'Debe seleccionar una forma de pago.'
    );
    return;
  }

  if (
    multaHojaPrestamo === 'si' &&
    !(Number(montoMultaPrestamo) > 0)
  ) {
    alert('Indique el monto de la multa por hoja.');
    return;
  }

  try { calcularBasePago(montoPagoPrestamo, selectedPrestamo, pagoPrestamoTarget); }
  catch (error) { alert(error.message); return; }
  setShowConfirmPagoPrestamo(true);
};

const confirmarPagoDesdePrestamo = async (distribucion) => {
  if (!pagoPrestamoTarget?.id_pago || !selectedPrestamo || guardandoPagoDistribucionRef.current) return;
  guardandoPagoDistribucionRef.current = true;
  setGuardandoPagoPrestamo(true);
  try {
    const fechaHoraLocal = localPlainDateTime();
    await registrarPagoDistribuido({
      idPago: pagoPrestamoTarget.id_pago,
      idPrestamo: selectedPrestamo.id_prestamo,
      distribucion,
      formaPago: formaPagoPrestamo,
      nota: String(notaPagoPrestamo || '').trim().toUpperCase() || null,
      fechaHora: fechaHoraLocal,
    });

    // Registrar multa por hoja, cuando corresponda
    try {
    if (
      multaHojaPrestamo === 'si' &&
      Number(montoMultaPrestamo) > 0 &&
      selectedSocioForHistorial?.id_socio
    ) {
      const multaBody = {
        id_socio:
          selectedSocioForHistorial.id_socio,
        multa_hoja: true,
        monto_multa_hoja: Number(
          montoMultaPrestamo
        ),
        fecha_hora: fechaHoraLocal,
      };

      const multaResponse = await fetch(
        `${SUPABASE_URL}/rest/v1/pago_multas`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            apikey: SUPABASE_ANON_KEY,
            Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
            Prefer: 'return=representation',
          },
          body: JSON.stringify(multaBody),
        }
      );

      if (!multaResponse.ok) {
        console.warn(
          'El pago se registró, pero no se pudo registrar la multa.'
        );
      }
    }

    } catch (errorMulta) {
      console.warn('El pago se registró, pero no se pudo confirmar la multa.', errorMulta);
    }
    setShowConfirmPagoPrestamo(false);
    setShowPagoPrestamoModal(false);
    setPagoPrestamoTarget(null);
    setMontoPagoPrestamo('');
    setFormaPagoPrestamo('');
    setNotaPagoPrestamo('');
    setMultaHojaPrestamo('no');
    setMontoMultaPrestamo('');

    // Recargar el historial del mismo préstamo después del pago confirmado.
    try {
      await handleVerDetallesPrestamo(selectedPrestamo);
      await fetchGlobalPrestamoStats();
    } catch (_) {
      alert('Pago registrado. No fue posible refrescar el historial; vuelve a abrirlo.');
    }

    setToastMessage(
      'Pago registrado correctamente.'
    );

    setTimeout(
      () => setToastMessage(''),
      3000
    );
  } catch (errorPago) {
    console.error(
      'ERROR REGISTRANDO PAGO DESDE PRÉSTAMOS:',
      errorPago
    );

    alert(
      errorPago.message ||
        'No se pudo registrar el pago.'
    );
  } finally {
    guardandoPagoDistribucionRef.current = false;
    setGuardandoPagoPrestamo(false);
  }
};
  
  const handleBackToListadoPrestamos = () => {
    setShowDetailsModal(false);
    setSelectedPrestamo(null);
    setHistorialPagosPrestamo([]);
  };

  const handleBackToMainView = () => {
    setShowPrestamoHistorial(false);
    setShowEditPrestamosModal(false);
    setSelectedSocioForHistorial(null);
    setSocioPrestamos([]);
    setSearchTerm('');
    setSearchResults([]);
    setError(null);
  };

 // ======================================================
// ============= ABRIR CANCELACIÓN PRÉSTAMO =============
// ======================================================

const abrirCancelarPrestamo = (prestamo) => {

  if (!prestamo?.canDelete) {
    alert(
      'Este préstamo no puede cancelarse porque ya tiene pagos registrados o supera el periodo permitido de 7 días.'
    );
    return;
  }

  setPrestamoCancelarTarget(prestamo);
  setPinCancelarPrestamo('');
  setMotivoCancelarPrestamo('');
  setErrorCancelarPrestamo('');
  setShowCancelarPrestamoModal(true);
};


// ======================================================
// ============= CONFIRMAR CANCELACIÓN ==================
// ======================================================

const confirmarCancelarPrestamo = async () => {

  if (!prestamoCancelarTarget?.id_prestamo) {
    setErrorCancelarPrestamo(
      'No se encontró el préstamo que desea cancelar.'
    );
    return;
  }

  const pinLimpio =
    String(pinCancelarPrestamo || '').trim();

  if (!/^\d{6}$/.test(pinLimpio)) {
    setErrorCancelarPrestamo(
      'Ingrese un PIN de administrador válido de 6 dígitos.'
    );
    return;
  }

  const motivoLimpio =
    String(motivoCancelarPrestamo || '').trim();

  if (motivoLimpio.length < 5) {
    setErrorCancelarPrestamo(
      'Indique el motivo de la cancelación.'
    );
    return;
  }

  if (!currentUserId) {
    setErrorCancelarPrestamo(
      'No se pudo identificar al usuario que inició sesión.'
    );
    return;
  }

  setCancelandoPrestamo(true);
  setErrorCancelarPrestamo('');

  try {

    const response = await fetch(
      `${SUPABASE_URL}/rest/v1/rpc/cancelar_prestamo_seguro`,
      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify({
          p_id_prestamo:
            prestamoCancelarTarget.id_prestamo,

          p_usuario_ref:
            String(currentUserId),

          p_pin:
            pinLimpio,

          p_motivo:
            motivoLimpio,
        }),
      }
    );

    if (!response.ok) {

      const detalle = await response.text();

      let mensaje =
        'No se pudo cancelar el préstamo.';

      try {
        const detalleJson = JSON.parse(detalle);

        mensaje =
          detalleJson?.message ||
          mensaje;

      } catch {
        // dejamos el mensaje general
      }

      throw new Error(mensaje);
    }

    setShowCancelarPrestamoModal(false);
    setPrestamoCancelarTarget(null);
    setPinCancelarPrestamo('');
    setMotivoCancelarPrestamo('');

    setToastMessage(
      'Préstamo cancelado correctamente. La información permanece disponible para restauración.'
    );

    if (selectedSocioForHistorial) {

      if (showEditPrestamosModal) {
        await handleEditarPrestamosSocio(
          selectedSocioForHistorial
        );
      }

      if (showPrestamoHistorial) {
        await handleVerHistorialPrestamosSocio(
          selectedSocioForHistorial
        );
      }
    }

    await fetchGlobalPrestamoStats();

    if (!idSocio) {
      await fetchAllSociosConPrestamoActivo();
    } else {
      await fetchPrestamosForUser(idSocio);
    }

    setTimeout(
      () => setToastMessage(''),
      4000
    );

  } catch (errorCancelacion) {

    console.error(
      'ERROR CANCELANDO PRÉSTAMO:',
      errorCancelacion
    );

    setErrorCancelarPrestamo(
      errorCancelacion.message ||
      'No se pudo cancelar el préstamo.'
    );

  } finally {

    setCancelandoPrestamo(false);

  }
};

// ======================================================
// ================ ABRIR MODIFICAR CORRIDA =============
// ======================================================

const abrirModificarCorrida = (prestamo) => {

  if (!prestamo?.canEdit) {

    alert(
      'Este préstamo no puede modificarse porque ya tiene pagos registrados o supera el periodo permitido de 7 días.'
    );

    return;
  }


  setPrestamoModificarTarget(prestamo);


  setCorridaEditada({

    monto_solicitado:
      prestamo.monto_solicitado ?? '',

    numero_plazos:
      prestamo.numero_plazos ?? '',

    tipo_plazo:
      prestamo.tipo_plazo || 'mensual',

    interes:
      prestamo.interes ?? '',

  });


  setPinModificarCorrida('');

  setMotivoModificarCorrida('');

  setErrorModificarCorrida('');

  setShowModificarCorridaModal(true);
};


// ======================================================
// =============== GUARDAR NUEVA CORRIDA ================
// ======================================================

const confirmarModificarCorrida = async () => {

  if (!prestamoModificarTarget?.id_prestamo) {

    setErrorModificarCorrida(
      'No se encontró el préstamo que desea modificar.'
    );

    return;
  }


  const monto =
    Number(corridaEditada.monto_solicitado);


  const plazos =
    Number(corridaEditada.numero_plazos);


  const puntosTasaEditada = tasaPuntosBase(corridaEditada.interes);
  const interes = puntosTasaEditada === null ? null : puntosTasaEditada / 100;


  const tipoPlazo =
    String(
      corridaEditada.tipo_plazo || ''
    ).toLowerCase();


  if (!(monto > 0)) {

    setErrorModificarCorrida(
      'Ingrese un monto solicitado válido.'
    );

    return;
  }


  if (
    !Number.isInteger(plazos) ||
    plazos <= 0
  ) {

    setErrorModificarCorrida(
      'Ingrese un número de plazos válido.'
    );

    return;
  }


  if (
    puntosTasaEditada === null
  ) {

    setErrorModificarCorrida(
      'Ingrese un interés válido de 0.00 a 999.99%, con máximo dos decimales.'
    );

    return;
  }


  if (
    ![
      'semanal',
      'quincenal',
      'mensual'
    ].includes(tipoPlazo)
  ) {

    setErrorModificarCorrida(
      'Seleccione un tipo de plazo válido.'
    );

    return;
  }


  const pinLimpio =
    String(
      pinModificarCorrida || ''
    ).trim();


  if (!/^\d{6}$/.test(pinLimpio)) {

    setErrorModificarCorrida(
      'Ingrese un PIN de administrador válido de 6 dígitos.'
    );

    return;
  }


  const motivoLimpio =
    String(
      motivoModificarCorrida || ''
    ).trim();


  if (motivoLimpio.length < 5) {

    setErrorModificarCorrida(
      'Indique el motivo de la modificación.'
    );

    return;
  }


  if (!currentUserId) {

    setErrorModificarCorrida(
      'No se pudo identificar al usuario que inició sesión.'
    );

    return;
  }


  setModificandoCorrida(true);

  setErrorModificarCorrida('');


  try {

    const response = await fetch(

      `${SUPABASE_URL}/rest/v1/rpc/modificar_corrida_prestamo_seguro`,

      {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization:
            `Bearer ${SUPABASE_ANON_KEY}`,
        },

        body: JSON.stringify({

          p_id_prestamo:
            prestamoModificarTarget.id_prestamo,

          p_usuario_ref:
            String(currentUserId),

          p_pin:
            pinLimpio,

          p_motivo:
            motivoLimpio,

          p_monto_solicitado:
            monto,

          p_numero_plazos:
            plazos,

          p_tipo_plazo:
            tipoPlazo,

          p_interes:
            interes,

        }),
      }
    );


    if (!response.ok) {

      const detalle =
        await response.text();


      let mensaje =
        'No se pudo modificar la corrida.';


      try {

        const detalleJson =
          JSON.parse(detalle);

        mensaje =
          detalleJson?.message ||
          mensaje;

      } catch {
        // dejamos mensaje general
      }


      throw new Error(mensaje);
    }


    setShowModificarCorridaModal(false);

    setPrestamoModificarTarget(null);

    setPinModificarCorrida('');

    setMotivoModificarCorrida('');


    const avisoTasa = await verificarTasaPersistida(prestamoModificarTarget.id_prestamo, puntosTasaEditada);
    if (avisoTasa) {
      alert('La operación fue enviada, pero requiere revisión. ' + avisoTasa + ' No registre pagos ni repita la modificación hasta verificar el préstamo.');
      setToastMessage('Corrida pendiente de verificar.');
    } else {
      setToastMessage('Corrida modificada correctamente. Tasa verificada: ' + tasaTexto(puntosTasaEditada) + '%. Movimiento registrado en auditoría.');
    }


    if (selectedSocioForHistorial) {

      await handleEditarPrestamosSocio(
        selectedSocioForHistorial
      );

    }


    await fetchGlobalPrestamoStats();


    if (!idSocio) {

      await fetchAllSociosConPrestamoActivo();

    } else {

      await fetchPrestamosForUser(idSocio);

    }


    setTimeout(
      () => setToastMessage(''),
      4000
    );


  } catch (errorModificacion) {

    console.error(
      'ERROR MODIFICANDO CORRIDA:',
      errorModificacion
    );


    setErrorModificarCorrida(
      errorModificacion.message ||
      'No se pudo modificar la corrida.'
    );


  } finally {

    setModificandoCorrida(false);

  }

};
  
  // --- Modal: reacciones/calculadora ---
  useEffect(() => {
    const pago = calcularPagoRequerido(
      newPrestamo.monto_solicitado,
      newPrestamo.interes,
      newPrestamo.numero_plazos
    );
    setPagoPeriodo(pago);
    const interesEst = (Number(newPrestamo.monto_solicitado || 0) * (Number(newPrestamo.interes || 0) / 100));
    setInteresPeriodoEstimado(interesEst);
    setAbonoCapitalPeriodo(Math.max(0, pago - interesEst));
  }, [newPrestamo.monto_solicitado, newPrestamo.interes, newPrestamo.numero_plazos]);

  useEffect(() => {
    if (idSocio) {
      setNewPrestamo((prev) => ({ ...prev, id_socio: String(idSocio) }));
    }
  }, [idSocio]);

// ======================================================
// =============== SUBIR DOCUMENTO ======================
// ======================================================

const subirDocumentoPrestamo = async ({
  file,
  idPrestamo,
  carpeta,
  prefijo,
}) => {
  if (!file) return null;

  const tiposPermitidos = [
    'application/pdf',
    'image/jpeg',
    'image/png',
  ];

  if (!tiposPermitidos.includes(file.type)) {
    throw new Error(
      'Solo se permiten archivos PDF, JPG o PNG.'
    );
  }

  const maxSize = 10 * 1024 * 1024;

  if (file.size > maxSize) {
    throw new Error(
      'El archivo no puede superar los 10 MB.'
    );
  }

  const extension =
    file.name.split('.').pop()?.toLowerCase() || 'bin';

  const nombreArchivo =
    `${prefijo}_${Date.now()}.${extension}`;

  const path =
    `prestamo_${idPrestamo}/${carpeta}/${nombreArchivo}`;

  const response = await fetch(
    `${SUPABASE_URL}/storage/v1/object/documentos-prestamos/${path}`,
    {
      method: 'POST',

      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type':
          file.type || 'application/octet-stream',

        'x-upsert': 'false',
      },

      body: file,
    }
  );

  if (!response.ok) {
    const detalle = await response.text();

    throw new Error(
      `No se pudo subir el documento. Detalle: ${detalle}`
    );
  }

  return path;
};
  
  const resetNuevoPrestamo = () => {
    setShowConfirmPrestamoModal(false);
    setTasaConfirmada(null);
    terminosConfirmadosRef.current = null;
    setErrorVistaCorrida('');
    cargaPrestamoAnteriorRef.current += 1;
    setCargandoDatosPrevios(false);
    setPrestamoBaseAnterior(null);
    setDocumentosAnteriores(documentosPreviosVacios());
    setReemplazosDocumentos(reemplazosDocumentosVacios());
 setNewPrestamo({
  id_socio: idSocio || '',

  tipo_fuente_ingreso: '',

  empleado_nombre_empresa: '',

  empleado_empresa_calle: '',
  empleado_empresa_numero: '',
  empleado_empresa_edificio: '',
  empleado_empresa_colonia: '',
  empleado_empresa_estado: '',
  empleado_empresa_pais: '',
  empleado_empresa_municipio: '',
  empleado_empresa_cp: '',
  empleado_empresa_entre_calles: '',
  empleado_empresa_referencias: '',

  empleado_ocupacion: '',
  empleado_tiempo_anios: '',
  empleado_tiempo_meses: '',
  empleado_tipo_contrato: '',
  empleado_ingreso_mensual_neto: '',
  empleado_comprueba_ingresos: '',
  empleado_tipo_comprobante: '',

  negocio_tipo: '',
  negocio_tiempo_anios: '',
  negocio_tiempo_meses: '',

  negocio_calle: '',
  negocio_numero: '',
  negocio_edificio: '',
  negocio_colonia: '',
  negocio_estado: '',
  negocio_pais: '',
  negocio_municipio: '',
  negocio_cp: '',
  negocio_entre_calles: '',
  negocio_referencias: '',

  negocio_formal: '',
  negocio_num_empleados: '',
  negocio_gastos_mensuales: '',
  negocio_utilidad_aproximada: '',

  monto_solicitado: '',
  numero_plazos: '',
  tipo_plazo: 'mensual',
  interes: '',
  fecha_solicitud: ''
});

setEvaluacionCrediticia({
  capacidad_pago_periodicidad: '',
  capacidad_pago_monto: '',

  destino_dinero: '',
  uso_generara_ingresos: '',
  tiempo_recuperacion: '',
  riesgo_si_no_funciona: '',

  otros_ingresos: '',
  accion_si_no_puede_pagar: '',
  accion_si_sin_ingresos_mes: '',
  accion_emergencia_fuerte: '',

  fuente_pago_prestamo: '',

  cuenta_con_aval: false,

  tiene_redes_sociales: '',
  redes_sociales_detalle: '',

  tiene_automovil: '',
  tiene_propiedades: '',

  garantia_declarada: '',
});

setAvalPrestamo({
  nombre: '',
  edad: '',
  celular: '',
  ocupacion: '',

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

  tiene_redes_sociales: '',
  redes_sociales_detalle: '',
});

setGarantiasPrestamo({
  propiedad_pertenece_a: 'SOLICITANTE',
  vehiculo_pertenece_a: 'SOLICITANTE',
  otro_pertenece_a: 'SOLICITANTE',

  propiedad_calle: '',
  propiedad_numero: '',
  propiedad_edificio: '',
  propiedad_colonia: '',
  propiedad_estado: '',
  propiedad_pais: '',
  propiedad_municipio: '',
  propiedad_cp: '',
  propiedad_entre_calles: '',
  propiedad_referencias: '',
  propiedad_tipo: '',
  propiedad_valor_estimado: '',
  propiedad_documentacion: '',
  propiedad_gravamenes: '',

  vehiculo_marca: '',
  vehiculo_modelo: '',
  vehiculo_anio: '',
  vehiculo_valor_estimado: '',
  vehiculo_documentacion: '',
  vehiculo_gravamenes: '',

  tiene_otro_activo: '',
  otro_tipo: '',
  otro_descripcion: '',
  otro_valor_estimado: '',
});

setArchivoComprobanteIngreso(null);
setArchivoIdentificacionAval(null);
setArchivoDocumentoPropiedad(null);
    setArchivoDocumentoVehiculo(null);

    setErroresFormulario({});
    
    setPagoPeriodo(0);
    setInteresPeriodoEstimado(0);
    setAbonoCapitalPeriodo(0);
  };

// ======================================================
// ===== CARGAR DATOS DEL ÚLTIMO PRÉSTAMO VIGENTE =======
// ======================================================

// Comprueba la disponibilidad del archivo privado sin descargarlo ni exponer su URL.
const comprobarDocumentoPrestamo = async (ruta, socioId, idPrestamoAnterior) => {
  if (!ruta || !socioId) return false;
  try {
    const origen = ruta.match(/^prestamo_(\d+)\//)?.[1];
    if (!origen) return false;
    // Una referencia heredada puede apuntar a un préstamo anterior al último.
    // Si es así, comprobamos que el préstamo de origen pertenece al mismo socio.
    if (String(origen) !== String(idPrestamoAnterior)) {
      const params = new URLSearchParams({
        id_prestamo: 'eq.' + origen, id_socio: 'eq.' + socioId,
        select: 'id_prestamo', limit: '1',
      });
      const origenResp = await fetch(SUPABASE_URL + '/rest/v1/prestamos?' + params, {
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
      });
      if (!origenResp.ok) return false;
      const origenData = await origenResp.json();
      if (!Array.isArray(origenData) || !origenData.some((p) => String(p.id_prestamo) === origen)) return false;
    }
    const pathSeguro = ruta.split('/').map(encodeURIComponent).join('/');
    const respuesta = await fetch(
      `${SUPABASE_URL}/storage/v1/object/sign/documentos-prestamos/${pathSeguro}`,
      {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', apikey: SUPABASE_ANON_KEY },
        body: JSON.stringify({ expiresIn: 60 }),
      }
    );
    if (!respuesta.ok) return false;
    const datos = await respuesta.json();
    return Boolean(datos?.signedURL || datos?.signedUrl);
  } catch (_) {
    return false;
  }
};

const cargarDatosPrestamoAnterior = async (idSocioSeleccionado) => {
  // Nunca conservar archivos ni datos del socio seleccionado previamente.
  resetNuevoPrestamo();
  if (!idSocioSeleccionado) return;
  const solicitud = ++cargaPrestamoAnteriorRef.current;
  const sigueVigente = () => cargaPrestamoAnteriorRef.current === solicitud;
  setNewPrestamo((prev) => ({ ...prev, id_socio: String(idSocioSeleccionado) }));
  setCargandoDatosPrevios(true);

  try {

    // ======================================================
    // ============== BUSCAR PRÉSTAMO VIGENTE ===============
    // ======================================================

    const prestamoResp = await fetch(
      `${SUPABASE_URL}/rest/v1/prestamos?id_socio=eq.${idSocioSeleccionado}&estatus=eq.activo&eliminado=eq.false&order=numero_prestamo_socio.desc&limit=1&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    if (!prestamoResp.ok) {
      throw new Error(
        'No se pudo consultar el préstamo anterior.'
      );
    }

    const prestamosData = await prestamoResp.json();
    const prestamoAnterior = prestamosData?.[0] || null;


    // ======================================================
    // ========= SI NO TIENE PRÉSTAMO VIGENTE ===============
    // ======================================================

    if (!sigueVigente()) return;
    if (!prestamoAnterior) return;


    const idPrestamoAnterior =
      prestamoAnterior.id_prestamo;


    // ======================================================
    // ================ CARGAR EVALUACIÓN ===================
    // ======================================================

    const evaluacionResp = await fetch(
      `${SUPABASE_URL}/rest/v1/evaluaciones_crediticias?id_prestamo=eq.${idPrestamoAnterior}&id_socio=eq.${idSocioSeleccionado}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    const evaluacionData =
      evaluacionResp.ok
        ? await evaluacionResp.json()
        : [];

    const evaluacionAnterior =
      evaluacionData?.[0] || null;


    // ======================================================
    // ==================== CARGAR AVAL ======================
    // ======================================================

    const avalResp = await fetch(
      `${SUPABASE_URL}/rest/v1/avales_prestamos?id_prestamo=eq.${idPrestamoAnterior}&id_socio=eq.${idSocioSeleccionado}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    const avalData =
      avalResp.ok
        ? await avalResp.json()
        : [];

    const avalAnterior =
      avalData?.[0] || null;


    // ======================================================
    // ================= CARGAR GARANTÍAS ===================
    // ======================================================

    const garantiasResp = await fetch(
      `${SUPABASE_URL}/rest/v1/garantias_prestamos?id_prestamo=eq.${idPrestamoAnterior}&id_socio=eq.${idSocioSeleccionado}&select=*`,
      {
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        },
      }
    );

    const garantiasData =
      garantiasResp.ok
        ? await garantiasResp.json()
        : [];

    const propiedadAnterior =
      garantiasData.find(
        (g) => g.tipo_garantia === 'PROPIEDAD'
      ) || null;

    const vehiculoAnterior =
      garantiasData.find(
        (g) => g.tipo_garantia === 'VEHICULO'
      ) || null;

    const otroAnterior =
      garantiasData.find(
        (g) => g.tipo_garantia === 'OTRO'
      ) || null;

    if (!sigueVigente()) return;
    const documentos = {
      socioId: String(idSocioSeleccionado),
      firmaAval: avalAnterior && String(avalAnterior.id_socio) === String(idSocioSeleccionado)
        ? firmaAvalDocumento(avalAnterior) : null,
      aval: documentoHeredable(avalAnterior, 'aval', idSocioSeleccionado),
      propiedad: documentoHeredable(propiedadAnterior, 'propiedad', idSocioSeleccionado),
      vehiculo: documentoHeredable(vehiculoAnterior, 'vehiculo', idSocioSeleccionado),
    };
    await Promise.all(['aval', 'propiedad', 'vehiculo'].map(async (tipo) => {
      if (documentos[tipo]) {
        documentos[tipo].disponible = await comprobarDocumentoPrestamo(documentos[tipo].ruta, idSocioSeleccionado, idPrestamoAnterior);
      }
    }));
    // Una respuesta retrasada no debe llenar la solicitud de otro socio.
    if (!sigueVigente()) return;


    // ======================================================
    // =========== PRECARGAR INFORMACIÓN LABORAL ============
    // ======================================================

    setNewPrestamo((prev) => {

      const nuevo = {
        ...prev,
        id_socio: String(idSocioSeleccionado),

        // INFORMACIÓN LABORAL
        tipo_fuente_ingreso:
          prestamoAnterior.tipo_fuente_ingreso || '',

        empleado_nombre_empresa:
          prestamoAnterior.empleado_nombre_empresa || '',

        empleado_empresa_calle:
          prestamoAnterior.empleado_empresa_calle || '',

        empleado_empresa_numero:
          prestamoAnterior.empleado_empresa_numero || '',

        empleado_empresa_edificio:
          prestamoAnterior.empleado_empresa_edificio || '',

        empleado_empresa_colonia:
          prestamoAnterior.empleado_empresa_colonia || '',

        empleado_empresa_estado:
          prestamoAnterior.empleado_empresa_estado || '',

        empleado_empresa_pais:
          prestamoAnterior.empleado_empresa_pais || '',

        empleado_empresa_municipio:
          prestamoAnterior.empleado_empresa_municipio || '',

        empleado_empresa_cp:
          prestamoAnterior.empleado_empresa_cp || '',

        empleado_empresa_entre_calles:
          prestamoAnterior.empleado_empresa_entre_calles || '',

        empleado_empresa_referencias:
          prestamoAnterior.empleado_empresa_referencias || '',

        empleado_ocupacion:
          prestamoAnterior.empleado_ocupacion || '',

        empleado_tiempo_anios:
          prestamoAnterior.empleado_tiempo_anios ?? '',

        empleado_tiempo_meses:
          prestamoAnterior.empleado_tiempo_meses ?? '',

        empleado_tipo_contrato:
          prestamoAnterior.empleado_tipo_contrato || '',

        empleado_ingreso_mensual_neto:
          prestamoAnterior.empleado_ingreso_mensual_neto ?? '',

        empleado_comprueba_ingresos:
          prestamoAnterior.empleado_comprueba_ingresos || '',

        empleado_tipo_comprobante:
          prestamoAnterior.empleado_tipo_comprobante || '',


        // NEGOCIO
        negocio_tipo:
          prestamoAnterior.negocio_tipo || '',

        negocio_tiempo_anios:
          prestamoAnterior.negocio_tiempo_anios ?? '',

        negocio_tiempo_meses:
          prestamoAnterior.negocio_tiempo_meses ?? '',

        negocio_calle:
          prestamoAnterior.negocio_calle || '',

        negocio_numero:
          prestamoAnterior.negocio_numero || '',

        negocio_edificio:
          prestamoAnterior.negocio_edificio || '',

        negocio_colonia:
          prestamoAnterior.negocio_colonia || '',

        negocio_estado:
          prestamoAnterior.negocio_estado || '',

        negocio_pais:
          prestamoAnterior.negocio_pais || '',

        negocio_municipio:
          prestamoAnterior.negocio_municipio || '',

        negocio_cp:
          prestamoAnterior.negocio_cp || '',

        negocio_entre_calles:
          prestamoAnterior.negocio_entre_calles || '',

        negocio_referencias:
          prestamoAnterior.negocio_referencias || '',

        negocio_formal:
          prestamoAnterior.negocio_formal || '',

        negocio_num_empleados:
          prestamoAnterior.negocio_num_empleados || '',

        negocio_gastos_mensuales:
          prestamoAnterior.negocio_gastos_mensuales || '',

        negocio_utilidad_aproximada:
          prestamoAnterior.negocio_utilidad_aproximada ?? '',


        // ==========================================
        // ESTOS SIEMPRE QUEDAN VACÍOS
        // ==========================================
        monto_solicitado: '',
        numero_plazos: '',
        tipo_plazo: 'mensual',
        interes: '',
        fecha_solicitud: '',
      };

      return nuevo;
    });


    // ======================================================
    // ============= PRECARGAR EVALUACIÓN ===================
    // ======================================================

    if (evaluacionAnterior) {

      setEvaluacionCrediticia({
        capacidad_pago_periodicidad:
          evaluacionAnterior.capacidad_pago_periodicidad || '',

        capacidad_pago_monto:
          evaluacionAnterior.capacidad_pago_monto ?? '',

        destino_dinero:
          evaluacionAnterior.destino_dinero || '',

        uso_generara_ingresos:
          evaluacionAnterior.uso_generara_ingresos === true
            ? 'SI'
            : evaluacionAnterior.uso_generara_ingresos === false
            ? 'NO'
            : '',

        tiempo_recuperacion:
          evaluacionAnterior.tiempo_recuperacion || '',

        riesgo_si_no_funciona:
          evaluacionAnterior.riesgo_si_no_funciona || '',

        otros_ingresos:
          evaluacionAnterior.otros_ingresos || '',

        accion_si_no_puede_pagar:
          evaluacionAnterior.accion_si_no_puede_pagar || '',

        accion_si_sin_ingresos_mes:
          evaluacionAnterior.accion_si_sin_ingresos_mes || '',

        accion_emergencia_fuerte:
          evaluacionAnterior.accion_emergencia_fuerte || '',

        fuente_pago_prestamo:
          evaluacionAnterior.fuente_pago_prestamo || '',

        cuenta_con_aval:
          !!evaluacionAnterior.cuenta_con_aval,

        tiene_redes_sociales:
          evaluacionAnterior.tiene_redes_sociales === true
            ? 'SI'
            : evaluacionAnterior.tiene_redes_sociales === false
            ? 'NO'
            : '',

        redes_sociales_detalle:
          evaluacionAnterior.redes_sociales_detalle || '',

        tiene_automovil:
          evaluacionAnterior.tiene_automovil === true
            ? 'SI'
            : evaluacionAnterior.tiene_automovil === false
            ? 'NO'
            : '',

        tiene_propiedades:
          evaluacionAnterior.tiene_propiedades === true
            ? 'SI'
            : evaluacionAnterior.tiene_propiedades === false
            ? 'NO'
            : '',

        garantia_declarada:
          evaluacionAnterior.garantia_declarada || '',
      });

    }


    // ======================================================
    // ================= PRECARGAR AVAL ======================
    // ======================================================

    if (avalAnterior) {

      setAvalPrestamo({
        nombre:
          avalAnterior.nombre || '',

        edad:
          avalAnterior.edad ?? '',

        celular:
          avalAnterior.celular || '',

        ocupacion:
          avalAnterior.ocupacion || '',

        domicilio_calle:
          avalAnterior.domicilio_calle || '',

        domicilio_numero:
          avalAnterior.domicilio_numero || '',

        domicilio_edificio:
          avalAnterior.domicilio_edificio || '',

        domicilio_colonia:
          avalAnterior.domicilio_colonia || '',

        domicilio_estado:
          avalAnterior.domicilio_estado || '',

        domicilio_pais:
          avalAnterior.domicilio_pais || '',

        domicilio_municipio:
          avalAnterior.domicilio_municipio || '',

        domicilio_cp:
          avalAnterior.domicilio_cp || '',

        domicilio_entre_calles:
          avalAnterior.domicilio_entre_calles || '',

        domicilio_referencias:
          avalAnterior.domicilio_referencias || '',

        tiene_redes_sociales:
          avalAnterior.tiene_redes_sociales === true
            ? 'SI'
            : avalAnterior.tiene_redes_sociales === false
            ? 'NO'
            : '',

        redes_sociales_detalle:
          avalAnterior.redes_sociales_detalle || '',
      });

    }


    // ======================================================
    // =============== PRECARGAR GARANTÍAS ==================
    // ======================================================

    setGarantiasPrestamo((prev) => ({
      ...prev,

      propiedad_pertenece_a:
        propiedadAnterior?.pertenece_a || 'SOLICITANTE',

      propiedad_calle:
        propiedadAnterior?.propiedad_calle || '',

      propiedad_numero:
        propiedadAnterior?.propiedad_numero || '',

      propiedad_edificio:
        propiedadAnterior?.propiedad_edificio || '',

      propiedad_colonia:
        propiedadAnterior?.propiedad_colonia || '',

      propiedad_estado:
        propiedadAnterior?.propiedad_estado || '',

      propiedad_pais:
        propiedadAnterior?.propiedad_pais || '',

      propiedad_municipio:
        propiedadAnterior?.propiedad_municipio || '',

      propiedad_cp:
        propiedadAnterior?.propiedad_cp || '',

      propiedad_entre_calles:
        propiedadAnterior?.propiedad_entre_calles || '',

      propiedad_referencias:
        propiedadAnterior?.propiedad_referencias || '',

      propiedad_tipo:
        propiedadAnterior?.propiedad_tipo || '',

      propiedad_valor_estimado:
        propiedadAnterior?.valor_estimado ?? '',

      propiedad_documentacion:
        propiedadAnterior?.propiedad_documentacion || '',

      propiedad_gravamenes:
        propiedadAnterior?.propiedad_gravamenes || '',


      vehiculo_pertenece_a:
        vehiculoAnterior?.pertenece_a || 'SOLICITANTE',

      vehiculo_marca:
        vehiculoAnterior?.vehiculo_marca || '',

      vehiculo_modelo:
        vehiculoAnterior?.vehiculo_modelo || '',

      vehiculo_anio:
        vehiculoAnterior?.vehiculo_anio ?? '',

      vehiculo_valor_estimado:
        vehiculoAnterior?.valor_estimado ?? '',

      vehiculo_documentacion:
        vehiculoAnterior?.vehiculo_documentacion || '',

      vehiculo_gravamenes:
        vehiculoAnterior?.vehiculo_gravamenes || '',


      tiene_otro_activo:
        otroAnterior ? 'SI' : 'NO',

      otro_pertenece_a:
        otroAnterior?.pertenece_a || 'SOLICITANTE',

      otro_tipo:
        otroAnterior?.otro_tipo || '',

      otro_descripcion:
        otroAnterior?.otro_descripcion || '',

      otro_valor_estimado:
        otroAnterior?.valor_estimado ?? '',
    }));


    // ======================================================
    // ========= CONSERVAR DOCUMENTOS DEL ANTERIOR ==========
    // ======================================================

    setDocumentosAnteriores(documentos);


    setPrestamoBaseAnterior({
      id_prestamo:
        prestamoAnterior.id_prestamo,

      numero_prestamo_socio:
        prestamoAnterior.numero_prestamo_socio,
    });


  } catch (errorAnterior) {
    if (!sigueVigente()) return;

    console.error(
      'ERROR CARGANDO PRÉSTAMO ANTERIOR:',
      errorAnterior
    );

    alert(
      'No se pudieron cargar los datos del préstamo anterior.'
    );

  } finally {
    if (sigueVigente()) setCargandoDatosPrevios(false);
  }
};
  
 const terminosCorridaAlta = (puntos) => ({
    p_id_socio:Number(newPrestamo.id_socio),
    p_capital:Number(newPrestamo.monto_solicitado),
    p_tasa_periodo:puntos/100,
    p_plazos:Number(newPrestamo.numero_plazos),
    p_tipo_plazo:newPrestamo.tipo_plazo,
    p_fecha:toISODate(newPrestamo.fecha_solicitud)
  });

 const previsualizarCorridaAlta = async () => {
    if (previsualizandoCorrida || submitting || !terminosConfirmadosRef.current) return;
    const puntos=tasaPuntosBase(newPrestamo.interes);
    if (puntos===null || tasaConfirmada!==puntos ||
        JSON.stringify(terminosConfirmadosRef.current)!==JSON.stringify(terminosCorridaAlta(puntos))) {
      setErrorVistaCorrida('Los términos cambiaron. Vuelve a revisar el formulario.');
      return;
    }
    setErrorVistaCorrida('');
    setPrevisualizandoCorrida(true);
    try {
      await abrirVistaCorridaPrestamo(terminosConfirmadosRef.current);
    } catch(err) {
      setErrorVistaCorrida(err.message || 'No se pudo generar la corrida. No se registró ningún préstamo.');
    } finally {
      setPrevisualizandoCorrida(false);
    }
  };

 const handleCreatePrestamo = async (confirmado = false) => {
    if (submitting || cargandoDatosPrevios || previsualizandoCorrida) return;
    if (!newPrestamo.id_socio) return alert('Selecciona un socio.');
    if (!newPrestamo.tipo_fuente_ingreso) {
  return alert(
    'Seleccione si el socio es empleado o tiene negocio propio.'
  );
}

if (newPrestamo.tipo_fuente_ingreso === 'EMPLEADO') {
  if (!newPrestamo.empleado_nombre_empresa.trim()) {
    return alert('Indique el nombre de la empresa.');
  }

  if (!newPrestamo.empleado_ocupacion.trim()) {
    return alert('Indique la ocupación actual.');
  }

  if (!newPrestamo.empleado_ingreso_mensual_neto) {
    return alert('Indique el ingreso mensual neto.');
  }

  if (!newPrestamo.empleado_comprueba_ingresos) {
    return alert('Indique si puede comprobar ingresos.');
  }

  if (
    newPrestamo.empleado_comprueba_ingresos === 'SI' &&
    !newPrestamo.empleado_tipo_comprobante.trim()
  ) {
    return alert('Indique el tipo de comprobante.');
  }
}

if (newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO') {
  if (!newPrestamo.negocio_tipo.trim()) {
    return alert('Indique el tipo de negocio.');
  }

  if (!newPrestamo.negocio_formal) {
    return alert('Indique si el negocio es formal.');
  }

  if (!newPrestamo.negocio_num_empleados) {
    return alert('Indique cuántos empleados tiene.');
  }

  if (!newPrestamo.negocio_utilidad_aproximada) {
    return alert('Indique la utilidad aproximada.');
  }
}

// ================= VALIDACIÓN EVALUACIÓN CREDITICIA =================
if (!evaluacionCrediticia.capacidad_pago_periodicidad) {
  return alert(
    'Seleccione la periodicidad del pago máximo que puede realizar.'
  );
}

if (
  !evaluacionCrediticia.capacidad_pago_monto ||
  Number(evaluacionCrediticia.capacidad_pago_monto) <= 0
) {
  return alert(
    'Indique el monto máximo que puede pagar sin atrasarse.'
  );
}

if (!evaluacionCrediticia.destino_dinero.trim()) {
  return alert('Indique para qué necesita el dinero.');
}

if (!evaluacionCrediticia.uso_generara_ingresos) {
  return alert(
    'Indique si el uso del préstamo generará ingresos.'
  );
}

if (!evaluacionCrediticia.riesgo_si_no_funciona.trim()) {
  return alert(
    'Indique qué pasaría si el negocio, plan o proyecto no funciona.'
  );
}

if (!evaluacionCrediticia.accion_si_no_puede_pagar.trim()) {
  return alert(
    'Indique qué haría si no puede pagar una mensualidad.'
  );
}

if (!evaluacionCrediticia.accion_si_sin_ingresos_mes.trim()) {
  return alert(
    'Indique qué pasaría si deja de recibir dinero un mes.'
  );
}

if (!evaluacionCrediticia.accion_emergencia_fuerte.trim()) {
  return alert(
    'Indique cómo resolvería una emergencia fuerte.'
  );
}

if (!evaluacionCrediticia.fuente_pago_prestamo.trim()) {
  return alert(
    'Debe indicar exactamente de dónde saldrá el dinero para pagar el préstamo.'
  );
}


// ================= VALIDACIÓN AVAL =================
if (evaluacionCrediticia.cuenta_con_aval) {
  if (!avalPrestamo.nombre.trim()) {
    return alert('Indique el nombre del aval.');
  }

  if (!avalPrestamo.edad) {
    return alert('Indique la edad del aval.');
  }

  if (!avalPrestamo.celular.trim()) {
    return alert('Indique el celular del aval.');
  }

  if (!avalPrestamo.ocupacion.trim()) {
    return alert('Indique a qué se dedica el aval.');
  }
}  

// ================= VALIDACIÓN GARANTÍAS =================

// PROPIEDAD
if (evaluacionCrediticia.tiene_propiedades === 'SI') {

  if (!garantiasPrestamo.propiedad_tipo) {
    return alert(
      'Seleccione el tipo de propiedad.'
    );
  }

  if (!garantiasPrestamo.propiedad_calle.trim()) {
    return alert(
      'Indique la dirección de la propiedad.'
    );
  }

  if (
    !garantiasPrestamo.propiedad_valor_estimado ||
    Number(garantiasPrestamo.propiedad_valor_estimado) <= 0
  ) {
    return alert(
      'Indique el valor estimado de la propiedad.'
    );
  }
}


// VEHÍCULO
if (evaluacionCrediticia.tiene_automovil === 'SI') {

  if (!garantiasPrestamo.vehiculo_marca.trim()) {
    return alert(
      'Indique la marca del vehículo.'
    );
  }

  if (!garantiasPrestamo.vehiculo_modelo.trim()) {
    return alert(
      'Indique el modelo del vehículo.'
    );
  }

  if (!garantiasPrestamo.vehiculo_anio) {
    return alert(
      'Indique el año del vehículo.'
    );
  }

  if (
    !garantiasPrestamo.vehiculo_valor_estimado ||
    Number(garantiasPrestamo.vehiculo_valor_estimado) <= 0
  ) {
    return alert(
      'Indique el valor estimado del vehículo.'
    );
  }
  
}


// OTRO ACTIVO
if (garantiasPrestamo.tiene_otro_activo === 'SI') {

  if (!garantiasPrestamo.otro_tipo.trim()) {
    return alert(
      'Indique qué tipo de activo dejará en garantía.'
    );
  }

  if (!garantiasPrestamo.otro_descripcion.trim()) {
    return alert(
      'Describa el activo que dejará en garantía.'
    );
  }

  if (
    !garantiasPrestamo.otro_valor_estimado ||
    Number(garantiasPrestamo.otro_valor_estimado) <= 0
  ) {
    return alert(
      'Indique el valor estimado del activo.'
    );
  }
}
    
    if (!newPrestamo.monto_solicitado || Number(newPrestamo.monto_solicitado) <= 0) return alert('Monto inválido.');
    if (!newPrestamo.numero_plazos || Number(newPrestamo.numero_plazos) <= 0) return alert('Plazos inválidos.');
    const puntosTasaCapturada = tasaPuntosBase(newPrestamo.interes);
    if (puntosTasaCapturada === null) return alert('Interés por periodo inválido. Ingrese una tasa de 0.00 a 999.99%, con máximo dos decimales.');

// ======================================================
// ========= VALIDACIÓN FINAL DE DOCUMENTOS =============
// ======================================================

const erroresArchivos = {};


// ======================================================
// ===================== AVAL ============================
// ======================================================
// Si existe un documento heredado del préstamo anterior,
// no obligamos a seleccionar nuevamente el archivo.
// Si NO existe documento anterior, validamos el nuevo.

if (
  evaluacionCrediticia.cuenta_con_aval &&
  (archivoIdentificacionAval || !documentosReutilizables.aval)
) {
  const errorAval = validarArchivoPrestamo(
    archivoIdentificacionAval
  );

  if (errorAval) {
    erroresArchivos.identificacionAval = errorAval;
  }
}


// ======================================================
// ================= PROPIEDAD ===========================
// ======================================================
// Igual que con el aval: si el préstamo anterior ya tiene
// documento de propiedad, puede reutilizarse.

if (
  evaluacionCrediticia.tiene_propiedades === 'SI' &&
  (archivoDocumentoPropiedad || !documentosReutilizables.propiedad)
) {
  const errorPropiedad = validarArchivoPrestamo(
    archivoDocumentoPropiedad
  );

  if (errorPropiedad) {
    erroresArchivos.documentoPropiedad = errorPropiedad;
  }
}


// ======================================================
// ================== VEHÍCULO ===========================
// ======================================================

if (
  evaluacionCrediticia.tiene_automovil === 'SI' &&
  (archivoDocumentoVehiculo || !documentosReutilizables.vehiculo)
) {
  const errorVehiculo = validarArchivoPrestamo(
    archivoDocumentoVehiculo
  );

  if (errorVehiculo) {
    erroresArchivos.documentoVehiculo = errorVehiculo;
  }
}


// ======================================================
// ============== MOSTRAR ERRORES ========================
// ======================================================

setErroresFormulario((prev) => ({
  ...prev,
  identificacionAval: '',
  documentoPropiedad: '',
  documentoVehiculo: '',
  ...erroresArchivos,
}));

if (Object.keys(erroresArchivos).length > 0) {

  alert(
    'Hay documentos pendientes o incorrectos. Revise los campos marcados en rojo.'
  );

  return;
}
// ======================================================
// ============== CONFIRMACIÓN FINAL =====================
// ======================================================

// Solo el botón de confirmación explícita puede autorizar el alta.
// React entrega un evento al onClick; un objeto no equivale a true.
if (confirmado !== true) {
  terminosConfirmadosRef.current = terminosCorridaAlta(puntosTasaCapturada);
  setErrorVistaCorrida('');
  setTasaConfirmada(puntosTasaCapturada);
  setShowConfirmPrestamoModal(true);
  return;
}

if (tasaConfirmada !== puntosTasaCapturada) {
  setShowConfirmPrestamoModal(false);
  setTasaConfirmada(null);
  terminosConfirmadosRef.current = null;
  return alert('La tasa cambió después de revisar la información. Confirme nuevamente antes de guardar.');
}
if (!terminosConfirmadosRef.current || JSON.stringify(terminosConfirmadosRef.current)!==JSON.stringify(terminosCorridaAlta(puntosTasaCapturada))) {
  setShowConfirmPrestamoModal(false);
  setTasaConfirmada(null);
  terminosConfirmadosRef.current = null;
  return alert('Los términos del préstamo cambiaron. Confirme nuevamente antes de guardar.');
}
terminosConfirmadosRef.current = null;
setShowConfirmPrestamoModal(false);
   
    const fechaSolicitudISO = toISODate(newPrestamo.fecha_solicitud);
    const nPlazos = Number(newPrestamo.numero_plazos);
    const pagoRequerido = Number(pagoPeriodo.toFixed(2));
    const fechaVencimientoISO = addPeriod(fechaSolicitudISO, newPrestamo.tipo_plazo, nPlazos);

let idPrestamoCreado = null;
    
    setSubmitting(true);
    try {
      const reutilizaciones = [
        ['aval', documentosReutilizables.aval, archivoIdentificacionAval],
        ['propiedad', documentosReutilizables.propiedad, archivoDocumentoPropiedad],
        ['vehiculo', documentosReutilizables.vehiculo, archivoDocumentoVehiculo],
      ];
      const faltantes = await Promise.all(reutilizaciones.map(async ([tipo, ruta, archivo]) =>
        ruta && !archivo && !(await comprobarDocumentoPrestamo(ruta, newPrestamo.id_socio, prestamoBaseAnterior?.id_prestamo)) ? tipo : null
      ));
      if (faltantes.some(Boolean)) {
        setDocumentosAnteriores((prev) => {
          const actualizado = { ...prev };
          faltantes.filter(Boolean).forEach((tipo) => {
            if (actualizado[tipo]) actualizado[tipo] = { ...actualizado[tipo], disponible: false };
          });
          return actualizado;
        });
        throw new Error('Algún documento anterior ya no está disponible. Adjunte el documento correspondiente antes de guardar.');
      }
      // 1) Insert préstamo (incluye fecha_vencimiento si tu tabla la usa)
     const bodyPrestamo = {
  id_socio: Number(newPrestamo.id_socio),

  // ================= INFORMACIÓN LABORAL =================
  tipo_fuente_ingreso:
    newPrestamo.tipo_fuente_ingreso,

  // ================= EMPLEADO =================
  empleado_nombre_empresa:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_nombre_empresa.trim().toUpperCase()
      : null,

  empleado_empresa_calle:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_calle.trim().toUpperCase()
      : null,

  empleado_empresa_numero:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_numero.trim().toUpperCase()
      : null,

  empleado_empresa_edificio:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_edificio.trim().toUpperCase() || null
      : null,

  empleado_empresa_colonia:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_colonia.trim().toUpperCase()
      : null,

  empleado_empresa_estado:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_estado
      : null,

  empleado_empresa_pais:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? (
          newPrestamo.empleado_empresa_estado === 'EXTRANJERO'
            ? newPrestamo.empleado_empresa_pais.trim().toUpperCase()
            : 'MÉXICO'
        )
      : null,

  empleado_empresa_municipio:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_municipio.trim().toUpperCase()
      : null,

  empleado_empresa_cp:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_cp
      : null,

  empleado_empresa_entre_calles:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_entre_calles.trim().toUpperCase()
      : null,

  empleado_empresa_referencias:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_empresa_referencias.trim().toUpperCase()
      : null,

  empleado_ocupacion:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_ocupacion.trim().toUpperCase()
      : null,

  empleado_tiempo_anios:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO' &&
    newPrestamo.empleado_tiempo_anios
      ? Number(newPrestamo.empleado_tiempo_anios)
      : null,

  empleado_tiempo_meses:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO' &&
    newPrestamo.empleado_tiempo_meses
      ? Number(newPrestamo.empleado_tiempo_meses)
      : null,

  empleado_tipo_contrato:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_tipo_contrato.trim().toUpperCase()
      : null,

  empleado_ingreso_mensual_neto:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? Number(newPrestamo.empleado_ingreso_mensual_neto || 0)
      : null,

  empleado_comprueba_ingresos:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO'
      ? newPrestamo.empleado_comprueba_ingresos
      : null,

  empleado_tipo_comprobante:
    newPrestamo.tipo_fuente_ingreso === 'EMPLEADO' &&
    newPrestamo.empleado_comprueba_ingresos === 'SI'
      ? newPrestamo.empleado_tipo_comprobante.trim().toUpperCase()
      : null,


  // ================= NEGOCIO PROPIO =================
  negocio_tipo:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_tipo.trim().toUpperCase()
      : null,

  negocio_tiempo_anios:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO' &&
    newPrestamo.negocio_tiempo_anios
      ? Number(newPrestamo.negocio_tiempo_anios)
      : null,

  negocio_tiempo_meses:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO' &&
    newPrestamo.negocio_tiempo_meses
      ? Number(newPrestamo.negocio_tiempo_meses)
      : null,

  negocio_calle:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_calle.trim().toUpperCase()
      : null,

  negocio_numero:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_numero.trim().toUpperCase()
      : null,

  negocio_edificio:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_edificio.trim().toUpperCase() || null
      : null,

  negocio_colonia:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_colonia.trim().toUpperCase()
      : null,

  negocio_estado:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_estado
      : null,

  negocio_pais:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? (
          newPrestamo.negocio_estado === 'EXTRANJERO'
            ? newPrestamo.negocio_pais.trim().toUpperCase()
            : 'MÉXICO'
        )
      : null,

  negocio_municipio:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_municipio.trim().toUpperCase()
      : null,

  negocio_cp:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_cp
      : null,

  negocio_entre_calles:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_entre_calles.trim().toUpperCase()
      : null,

  negocio_referencias:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_referencias.trim().toUpperCase()
      : null,

  negocio_formal:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_formal
      : null,

  negocio_num_empleados:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_num_empleados
      : null,

  negocio_gastos_mensuales:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? newPrestamo.negocio_gastos_mensuales.trim().toUpperCase()
      : null,

  negocio_utilidad_aproximada:
    newPrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
      ? Number(newPrestamo.negocio_utilidad_aproximada || 0)
      : null,


  // ================= PRÉSTAMO ACTUAL =================
  monto_solicitado:
    Number(newPrestamo.monto_solicitado),

  numero_plazos:
    nPlazos,

  tipo_plazo:
    newPrestamo.tipo_plazo,

  interes:
    puntosTasaCapturada / 100,

  fecha_solicitud:
    fechaSolicitudISO,

       fecha_hora_solicitud:
  new Date().toISOString(),

  fecha_vencimiento:
    fechaVencimientoISO,

  pago_requerido:
    pagoRequerido,

  estatus:
    'activo'
};

      const rPrest = await fetch(`${SUPABASE_URL}/rest/v1/prestamos`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_ANON_KEY,
          Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
          Prefer: 'return=representation'
        },
        body: JSON.stringify(bodyPrestamo)
      });

      if (!rPrest.ok) {
        const msg = await rPrest.text();
        throw new Error(`No se pudo registrar el préstamo. Detalle: ${msg}`);
      }

      const prestInsert = await rPrest.json();
      const prestamo = prestInsert[0];
      const id_prestamo = prestamo?.id_prestamo;
      
      idPrestamoCreado = id_prestamo;

if (!id_prestamo) {
  throw new Error(
    'El préstamo fue registrado pero no se obtuvo su ID.'
  );
}

// ======================================================
// ============== SUBIR ARCHIVOS ========================
// ======================================================

let identificacionAvalPath =
  documentosReutilizables.aval || null;

let documentoPropiedadPath =
  documentosReutilizables.propiedad || null;

let documentoVehiculoPath =
  documentosReutilizables.vehiculo || null;

// Identificación del aval
if (
  evaluacionCrediticia.cuenta_con_aval &&
  archivoIdentificacionAval
) {
  identificacionAvalPath =
    await subirDocumentoPrestamo({
      file: archivoIdentificacionAval,
      idPrestamo: id_prestamo,
      carpeta: 'aval',
      prefijo: 'identificacion_aval',
    });
}

// Documento de propiedad: un archivo nuevo tiene prioridad sobre la referencia heredada.
if (evaluacionCrediticia.tiene_propiedades === 'SI' && archivoDocumentoPropiedad) {
  documentoPropiedadPath = await subirDocumentoPrestamo({
    file: archivoDocumentoPropiedad,
    idPrestamo: id_prestamo,
    carpeta: 'propiedad',
    prefijo: 'documento_propiedad',
  });
}

// Documento del vehículo: subir el archivo en lugar de limitarse a validarlo.
if (evaluacionCrediticia.tiene_automovil === 'SI' && archivoDocumentoVehiculo) {
  documentoVehiculoPath = await subirDocumentoPrestamo({
    file: archivoDocumentoVehiculo,
    idPrestamo: id_prestamo,
    carpeta: 'vehiculo',
    prefijo: 'documento_vehiculo',
  });
}

// ======================================================
// ============ GUARDAR EVALUACIÓN CREDITICIA ==========
// ======================================================

const evaluacionBody = {
  id_prestamo,
  id_socio: Number(newPrestamo.id_socio),

  capacidad_pago_periodicidad:
    evaluacionCrediticia.capacidad_pago_periodicidad,

  capacidad_pago_monto:
    Number(
      evaluacionCrediticia.capacidad_pago_monto
    ),

  destino_dinero:
    evaluacionCrediticia.destino_dinero
      .trim()
      .toUpperCase(),

  uso_generara_ingresos:
    evaluacionCrediticia.uso_generara_ingresos === 'SI',

  tiempo_recuperacion:
    evaluacionCrediticia.uso_generara_ingresos === 'SI'
      ? evaluacionCrediticia.tiempo_recuperacion
          .trim()
          .toUpperCase() || null
      : null,

  riesgo_si_no_funciona:
    evaluacionCrediticia.riesgo_si_no_funciona
      .trim()
      .toUpperCase(),

  otros_ingresos:
    evaluacionCrediticia.otros_ingresos
      .trim()
      .toUpperCase() || null,

  accion_si_no_puede_pagar:
    evaluacionCrediticia.accion_si_no_puede_pagar
      .trim()
      .toUpperCase(),

  accion_si_sin_ingresos_mes:
    evaluacionCrediticia.accion_si_sin_ingresos_mes
      .trim()
      .toUpperCase(),

  accion_emergencia_fuerte:
    evaluacionCrediticia.accion_emergencia_fuerte
      .trim()
      .toUpperCase(),

  fuente_pago_prestamo:
    evaluacionCrediticia.fuente_pago_prestamo
      .trim()
      .toUpperCase(),

  cuenta_con_aval:
    evaluacionCrediticia.cuenta_con_aval,

  tiene_redes_sociales:
    evaluacionCrediticia.tiene_redes_sociales === 'SI'
      ? true
      : evaluacionCrediticia.tiene_redes_sociales === 'NO'
      ? false
      : null,

  redes_sociales_detalle:
    evaluacionCrediticia.tiene_redes_sociales === 'SI'
      ? evaluacionCrediticia.redes_sociales_detalle
          .trim()
          .toUpperCase() || null
      : null,

  tiene_automovil:
    evaluacionCrediticia.tiene_automovil === 'SI'
      ? true
      : evaluacionCrediticia.tiene_automovil === 'NO'
      ? false
      : null,

  tiene_propiedades:
    evaluacionCrediticia.tiene_propiedades === 'SI'
      ? true
      : evaluacionCrediticia.tiene_propiedades === 'NO'
      ? false
      : null,

  garantia_declarada:
    evaluacionCrediticia.garantia_declarada
      .trim()
      .toUpperCase() || null,
};


const rEvaluacion = await fetch(
  `${SUPABASE_URL}/rest/v1/evaluaciones_crediticias`,
  {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_ANON_KEY,
      Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      Prefer: 'return=minimal',
    },
    body: JSON.stringify(evaluacionBody),
  }
);

if (!rEvaluacion.ok) {
  const detalle =
    await rEvaluacion.text();

  throw new Error(
    `El préstamo se creó, pero no se pudo guardar la evaluación crediticia. Detalle: ${detalle}`
  );
}


// ======================================================
// ================= GUARDAR AVAL =======================
// ======================================================

if (evaluacionCrediticia.cuenta_con_aval) {

  const avalBody = {
    id_prestamo,
    id_socio: Number(newPrestamo.id_socio),
    identificacion_path:
  identificacionAvalPath,

    nombre:
      avalPrestamo.nombre
        .trim()
        .toUpperCase(),

    edad:
      Number(avalPrestamo.edad),

    celular:
      avalPrestamo.celular.trim(),

    ocupacion:
      avalPrestamo.ocupacion
        .trim()
        .toUpperCase(),

    domicilio_calle:
      avalPrestamo.domicilio_calle
        .trim()
        .toUpperCase(),

    domicilio_numero:
      avalPrestamo.domicilio_numero
        .trim()
        .toUpperCase(),

    domicilio_edificio:
      avalPrestamo.domicilio_edificio
        .trim()
        .toUpperCase() || null,

    domicilio_colonia:
      avalPrestamo.domicilio_colonia
        .trim()
        .toUpperCase(),

    domicilio_estado:
      avalPrestamo.domicilio_estado || null,

    domicilio_pais:
      avalPrestamo.domicilio_estado === 'EXTRANJERO'
        ? avalPrestamo.domicilio_pais
            .trim()
            .toUpperCase()
        : 'MÉXICO',

    domicilio_municipio:
      avalPrestamo.domicilio_municipio
        .trim()
        .toUpperCase(),

    domicilio_cp:
      avalPrestamo.domicilio_cp.trim(),

    domicilio_entre_calles:
      avalPrestamo.domicilio_entre_calles
        .trim()
        .toUpperCase() || null,

    domicilio_referencias:
      avalPrestamo.domicilio_referencias
        .trim()
        .toUpperCase() || null,

    tiene_redes_sociales:
      avalPrestamo.tiene_redes_sociales === 'SI'
        ? true
        : avalPrestamo.tiene_redes_sociales === 'NO'
        ? false
        : null,

    redes_sociales_detalle:
      avalPrestamo.tiene_redes_sociales === 'SI'
        ? avalPrestamo.redes_sociales_detalle
            .trim()
            .toUpperCase() || null
        : null,
  };


  const rAval = await fetch(
    `${SUPABASE_URL}/rest/v1/avales_prestamos`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(avalBody),
    }
  );

  if (!rAval.ok) {
    const detalle =
      await rAval.text();

    throw new Error(
      `El préstamo se creó, pero no se pudo guardar el aval. Detalle: ${detalle}`
    );
  }
}

// ======================================================
// =============== GUARDAR GARANTÍAS ===================
// ======================================================

const garantiasParaGuardar = [];

// PROPIEDAD
if (evaluacionCrediticia.tiene_propiedades === 'SI') {
  garantiasParaGuardar.push({
    id_prestamo,
    id_socio: Number(newPrestamo.id_socio),

    pertenece_a: garantiasPrestamo.propiedad_pertenece_a,
    tipo_garantia: 'PROPIEDAD',

    documento_path:
  documentoPropiedadPath,

    descripcion:
      `PROPIEDAD ${garantiasPrestamo.propiedad_tipo}`,

    valor_estimado:
      Number(garantiasPrestamo.propiedad_valor_estimado),

    propiedad_calle:
      garantiasPrestamo.propiedad_calle.trim().toUpperCase(),

    propiedad_numero:
      garantiasPrestamo.propiedad_numero.trim().toUpperCase(),

    propiedad_edificio:
      garantiasPrestamo.propiedad_edificio.trim().toUpperCase() || null,

    propiedad_colonia:
      garantiasPrestamo.propiedad_colonia.trim().toUpperCase(),

    propiedad_estado:
      garantiasPrestamo.propiedad_estado || null,

    propiedad_pais:
      garantiasPrestamo.propiedad_estado === 'EXTRANJERO'
        ? garantiasPrestamo.propiedad_pais.trim().toUpperCase()
        : 'MÉXICO',

    propiedad_municipio:
      garantiasPrestamo.propiedad_municipio.trim().toUpperCase(),

    propiedad_cp:
      garantiasPrestamo.propiedad_cp.trim(),

    propiedad_entre_calles:
      garantiasPrestamo.propiedad_entre_calles.trim().toUpperCase() || null,

    propiedad_referencias:
      garantiasPrestamo.propiedad_referencias.trim().toUpperCase() || null,

    propiedad_tipo:
      garantiasPrestamo.propiedad_tipo,

    propiedad_documentacion:
      garantiasPrestamo.propiedad_documentacion.trim().toUpperCase() || null,

    propiedad_gravamenes:
      garantiasPrestamo.propiedad_gravamenes.trim().toUpperCase() || null,

    vehiculo_marca: null,
    vehiculo_modelo: null,
    vehiculo_anio: null,
    vehiculo_documentacion: null,
    vehiculo_gravamenes: null,

    otro_tipo: null,
    otro_descripcion: null,
  });
}

// VEHÍCULO
if (evaluacionCrediticia.tiene_automovil === 'SI') {
  garantiasParaGuardar.push({
    id_prestamo,
    id_socio: Number(newPrestamo.id_socio),

    pertenece_a: garantiasPrestamo.vehiculo_pertenece_a,
    tipo_garantia: 'VEHICULO',
    documento_path:
  documentoVehiculoPath,

    descripcion:
      `${garantiasPrestamo.vehiculo_marca} ${garantiasPrestamo.vehiculo_modelo}`
        .trim()
        .toUpperCase(),

    valor_estimado:
      Number(garantiasPrestamo.vehiculo_valor_estimado),

    propiedad_calle: null,
    propiedad_numero: null,
    propiedad_edificio: null,
    propiedad_colonia: null,
    propiedad_estado: null,
    propiedad_pais: null,
    propiedad_municipio: null,
    propiedad_cp: null,
    propiedad_entre_calles: null,
    propiedad_referencias: null,
    propiedad_tipo: null,
    propiedad_documentacion: null,
    propiedad_gravamenes: null,

    vehiculo_marca:
      garantiasPrestamo.vehiculo_marca.trim().toUpperCase(),

    vehiculo_modelo:
      garantiasPrestamo.vehiculo_modelo.trim().toUpperCase(),

    vehiculo_anio:
      Number(garantiasPrestamo.vehiculo_anio),

    vehiculo_documentacion:
      garantiasPrestamo.vehiculo_documentacion.trim().toUpperCase() || null,

    vehiculo_gravamenes:
      garantiasPrestamo.vehiculo_gravamenes.trim().toUpperCase() || null,

    otro_tipo: null,
    otro_descripcion: null,
  });
}

// OTRO ACTIVO
if (garantiasPrestamo.tiene_otro_activo === 'SI') {
  garantiasParaGuardar.push({
    id_prestamo,
    id_socio: Number(newPrestamo.id_socio),

    pertenece_a: garantiasPrestamo.otro_pertenece_a,
    tipo_garantia: 'OTRO',
    documento_path: null,

    descripcion:
      garantiasPrestamo.otro_descripcion.trim().toUpperCase(),

    valor_estimado:
      Number(garantiasPrestamo.otro_valor_estimado),

    propiedad_calle: null,
    propiedad_numero: null,
    propiedad_edificio: null,
    propiedad_colonia: null,
    propiedad_estado: null,
    propiedad_pais: null,
    propiedad_municipio: null,
    propiedad_cp: null,
    propiedad_entre_calles: null,
    propiedad_referencias: null,
    propiedad_tipo: null,
    propiedad_documentacion: null,
    propiedad_gravamenes: null,

    vehiculo_marca: null,
    vehiculo_modelo: null,
    vehiculo_anio: null,
    vehiculo_documentacion: null,
    vehiculo_gravamenes: null,

    otro_tipo:
      garantiasPrestamo.otro_tipo.trim().toUpperCase(),

    otro_descripcion:
      garantiasPrestamo.otro_descripcion.trim().toUpperCase(),
  });
}

if (garantiasParaGuardar.length > 0) {
  const rGarantias = await fetch(
    `${SUPABASE_URL}/rest/v1/garantias_prestamos`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
        Prefer: 'return=minimal',
      },
      body: JSON.stringify(garantiasParaGuardar),
    }
  );

  if (!rGarantias.ok) {
    const detalle = await rGarantias.text();

    throw new Error(
      `El préstamo se creó, pero no se pudieron guardar las garantías. Detalle: ${detalle}`
    );
  }
}
      
      // Comprobante de ingresos opcional; nunca bloquea ni duplica el alta.
      // El pendiente se deduce del préstamo ya creado si aún no hay archivo vinculado.
      let avisoComprobante = '';
      const requiereComprobanteIngreso = bodyPrestamo.tipo_fuente_ingreso === 'EMPLEADO' &&
        bodyPrestamo.empleado_comprueba_ingresos === 'SI' && !!bodyPrestamo.empleado_tipo_comprobante;
      if (requiereComprobanteIngreso && archivoComprobanteIngreso) {
        try {
          await guardarComprobanteIngreso({ file: archivoComprobanteIngreso, idPrestamo: id_prestamo, idSocio: bodyPrestamo.id_socio });
        } catch (err) {
          avisoComprobante = ' El préstamo quedó registrado; no se pudo confirmar el comprobante. Revisa su expediente para adjuntarlo si está pendiente.';
          alert((err.message || 'No se confirmó el comprobante.') + avisoComprobante);
        }
      } else if (requiereComprobanteIngreso) {
        avisoComprobante = ' Comprobante de ingresos pendiente.';
      }
      // La corrida se crea en la misma transacción SQL que el préstamo.
      const avisoTasa = await verificarTasaPersistida(id_prestamo, puntosTasaCapturada);
      if (avisoTasa) {
        alert('El préstamo ya fue registrado, pero requiere revisión. ' + avisoTasa + ' No registre pagos ni vuelva a darlo de alta. Revise el préstamo en la base de datos.');
        setToastMessage('Préstamo pendiente de verificar.');
      } else {
        setToastMessage('Préstamo creado correctamente. Tasa verificada: ' + tasaTexto(puntosTasaCapturada) + '%.' + avisoComprobante);
      }
      setShowAddPrestamoModal(false);
      resetNuevoPrestamo();

      fetchGlobalPrestamoStats();
      if (!idSocio) fetchAllSociosConPrestamoActivo();
      else fetchPrestamosForUser(idSocio);
  } catch (e) {

  console.error('ERROR CREANDO PRÉSTAMO:', e);

  if (idPrestamoCreado) {
    // El motor ya creó el préstamo y sus cuotas en forma atómica.
    // No borrar sus movimientos ni intentar una segunda alta ante un error de expediente.
    alert('El préstamo #' + idPrestamoCreado + ' ya fue registrado con su corrida. No vuelvas a darlo de alta. Revisa el expediente y, si procede, utiliza la cancelación auditada con PIN. Detalle: ' + (e.message || 'Error de expediente.'));
    setShowAddPrestamoModal(false);
    fetchGlobalPrestamoStats();
    if (!idSocio) fetchAllSociosConPrestamoActivo();
    else fetchPrestamosForUser(idSocio);
  } else {
    alert(e.message || 'No se pudo guardar el préstamo. Los datos capturados permanecen para que pueda corregirlos.');
  }

} finally {

  setSubmitting(false);
  setTimeout(() => setToastMessage(''), 3000);

}

};

  // ============================
  // Render
  // ============================
  return (
 <div className="p-4 md:p-6 space-y-5 md:space-y-6">
    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
        <h2 className="text-xl md:text-2xl font-bold text-slate-900 mb-1 md:mb-2">Préstamos</h2>
          <p className="text-slate-600">Consulta el detalle de los préstamos de los socios</p>
        </div>
        {currentUserRole === 'admin' && (
          <button
            onClick={() => {
              setShowAddPrestamoModal(true);
              if (idSocio) cargarDatosPrestamoAnterior(idSocio);
            }}
          className="w-full md:w-auto px-4 py-3 md:py-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors font-medium"
          >
            Registrar nuevo préstamo
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Total de Socios con Préstamo</h3>
              <p className="text-xl md:text-2xl font-bold text-orange-600">{totalSociosConPrestamo.toLocaleString()}</p>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
          <div className="flex items-center space-x-3 mb-4">
            <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center">
              <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
              </svg>
            </div>
            <div>
              <h3 className="font-semibold text-slate-900">Total de Dinero Prestado</h3>
              <ImportePrivado valor={formatCurrency(totalDineroPrestado)} className="text-xl md:text-2xl font-bold text-purple-600" />
            </div>
          </div>
        </div>
      </div>

      {/* Búsqueda */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
      <h3 className="text-lg md:text-xl font-semibold text-slate-900 mb-4">Buscar Socio</h3>
        <input
          type="text"
          placeholder="Buscar por ID de Socio o Nombre Completo..."
          value={searchTerm}
          onFocus={() => { if (sociosList === null) fetchSocios(); }}
          onChange={e => {
            setSearchTerm(e.target.value.toLowerCase());
            if (sociosList === null) fetchSocios();
          }}
          className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
        />
        {searchTerm && sociosList && (sociosList.filter(
          s => s.id_socio.toString().includes(searchTerm) ||
          `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`.toLowerCase().includes(searchTerm)
        )).length > 0 && (
          <div className="mt-4 space-y-2">
            {sociosList.filter(
              s => s.id_socio.toString().includes(searchTerm) ||
              `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`.toLowerCase().includes(searchTerm)
            ).map((socio) => (
            <div key={socio.id_socio} className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 p-3 bg-slate-100 rounded-lg">
            <span className="text-slate-800 text-sm md:text-base">
                  ID: {socio.id_socio} - {socio.nombre} {socio.apellido_paterno} {socio.apellido_materno}
                </span>
             <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                  <button
                    onClick={() => handleVerHistorialPrestamosSocio(socio)}
                    className="px-3 py-1 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600"
                  >
                    Ver Historial de Préstamos
                  </button>
                  <button
                    onClick={() => handleEditarPrestamosSocio(socio)}
                    className="px-3 py-1 bg-green-500 text-white rounded-lg text-sm hover:bg-green-600"
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
        {searchTerm && sociosList && (sociosList.filter(
          s => s.id_socio.toString().includes(searchTerm) ||
          `${s.nombre} ${s.apellido_paterno} ${s.apellido_materno}`.toLowerCase().includes(searchTerm)
        )).length === 0 && (
          <p className="text-center text-slate-600 mt-4">No se encontraron resultados.</p>
        )}
      </div>

      {/* Socios con préstamos activos (admin) */}
{currentUserRole === 'admin' &&
  sociosConPrestamosActivos.length > 0 &&
  !showPrestamoHistorial &&
  !showEditPrestamosModal && (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
      <h3 className="text-lg md:text-xl font-semibold text-slate-900 mb-4">
        Socios con Préstamos Activos
      </h3>

      {loading && <p className="text-center text-slate-600">Cargando socios con préstamos...</p>}
      {error && !loading && <p className="text-center text-red-500">Error: {error}</p>}

      {!loading && !error && sociosConPrestamosActivos.length === 0 && (
        <p className="text-center text-slate-600">No hay socios con préstamos activos.</p>
      )}

      {!loading && !error && sociosConPrestamosActivos.length > 0 && (
        <>
          {/* Vista móvil */}
          <div className="md:hidden space-y-3">
            {sociosConPrestamosActivos.map((socio) => (
              <div
                key={socio.id_socio}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div>
                  <p className="text-xs text-slate-500">ID Socio</p>
                  <p className="font-semibold text-slate-900">{socio.id_socio}</p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Nombre Completo</p>
                  <p className="font-semibold text-slate-900">
                    {socio.nombre} {socio.apellido_paterno} {socio.apellido_materno}
                  </p>
                </div>

                <div className="flex flex-col gap-2 pt-2">
                  <button
                    onClick={() => handleVerHistorialPrestamosSocio(socio)}
                    className="w-full px-3 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600"
                  >
                    Ver Historial de Préstamos
                  </button>

                  <button
                    onClick={() => handleEditarPrestamosSocio(socio)}
                    className="w-full px-3 py-2 bg-green-500 text-white rounded-lg text-sm hover:bg-green-600"
                  >
                    Editar
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Vista escritorio */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200">
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">ID Socio</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Nombre Completo</th>
                  <th className="text-left py-3 px-4 font-semibold text-slate-700">Acciones</th>
                </tr>
              </thead>

              <tbody>
                {sociosConPrestamosActivos.map((socio) => (
                  <tr key={socio.id_socio} className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-4 px-4 text-slate-700">{socio.id_socio}</td>
                    <td className="py-4 px-4 font-medium text-slate-900">
                      {socio.nombre} {socio.apellido_paterno} {socio.apellido_materno}
                    </td>
                    <td className="py-4 px-4">
                      <div className="flex gap-2">
                        <button
                          onClick={() => handleVerHistorialPrestamosSocio(socio)}
                          className="px-3 py-1 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600"
                        >
                          Ver Historial de Préstamos
                        </button>

                        <button
                          onClick={() => handleEditarPrestamosSocio(socio)}
                          className="px-3 py-1 bg-green-500 text-white rounded-lg text-sm hover:bg-green-600"
                        >
                          Editar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )}

      {/* Tabla de préstamos del socio */}
      {!showPrestamoHistorial && !showEditPrestamosModal && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
          {loading && <p className="text-center text-slate-600">Cargando préstamos...</p>}
          {error && !loading && <p className="text-center text-red-500">Error: {error}</p>}
          {!loading && !error && prestamosList.length > 0 && (
           <div className="overflow-x-auto -mx-4 md:mx-0">
          <table className="w-full min-w-[640px]">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">ID Préstamo</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Monto Original</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Pago por periodo</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Saldo pendiente</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Tasa</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Vencimiento</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Estado</th>
                    <th className="text-left py-3 px-4 font-semibold text-slate-700">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {prestamosList.map((prestamo) => (
                    <tr key={prestamo.id_prestamo} className="border-b border-slate-100 hover:bg-slate-50">
                      <td className="py-4 px-4 text-slate-700">{prestamo.id_prestamo}</td>
                      <td className="py-4 px-4 font-bold text-slate-900">
                        {formatCurrency(parseFloat(prestamo.monto_solicitado) || 0)}
                      </td>
                      <td className="py-4 px-4 font-medium text-slate-900">
                        {formatCurrency(parseFloat(prestamo.pago_requerido) || 0)}
                      </td>
                      <td className="py-4 px-4"><SaldoPrestamo saldo={prestamo.saldoActual} compacto /></td>
                      <td className="py-4 px-4 text-orange-600 font-medium">{prestamo.interes}%</td>
                      <td className="py-4 px-4 text-slate-700">{prestamo.fecha_vencimiento}</td>
                      <td className="py-4 px-4">
                        <span
                          className={`px-3 py-1 rounded-full text-xs font-medium ${
                            prestamo.estatus === 'activo'
                              ? 'bg-green-100 text-green-700'
                              : prestamo.estatus === 'LIQUIDADO'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-red-100 text-red-700'
                          }`}
                        >
                          {prestamo.estatus}
                        </span>
                      </td>
                      <td className="py-4 px-4">
                    <div className="flex flex-col sm:flex-row gap-2 w-full md:w-auto">
                          <button
                            onClick={() => handleVerDetallesPrestamo(prestamo)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Historial de préstamos del socio */}
      {showPrestamoHistorial && selectedSocioForHistorial && !showEditPrestamosModal && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
         <h3 className="text-xl font-bold text-slate-900 mb-4">
  Historial de Préstamos de{' '}
  {selectedSocioForHistorial.nombre}{' '}
  {selectedSocioForHistorial.apellido_paterno}{' '}
  {selectedSocioForHistorial.apellido_materno || ''}
</h3>
          {loading && <p className="text-center text-slate-600">Cargando préstamos...</p>}
          {error && !loading && <p className="text-center text-red-500">Error: {error}</p>}
          {!loading && !error && socioPrestamos.length === 0 && (
            <p className="text-center text-slate-600">Este socio no tiene préstamos registrados.</p>
          )}
         {!loading && !error && socioPrestamos.length > 0 && (
  <div className="space-y-4">
    {socioPrestamos.map((prestamo) => (
      <div
        key={prestamo.id_prestamo}
        className="p-4 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3"
      >
                  <div>
                 <p className="font-medium text-slate-900">
  Préstamo No. {prestamo.numero_prestamo_socio} de{' '}
  {formatCurrency(prestamo.monto_solicitado)} solicitado el{' '}
  {formatFechaHoraSolicitud(
    prestamo.fecha_hora_solicitud,
    prestamo.fecha_solicitud
  )}
</p>
                    <SaldoPrestamo saldo={prestamo.saldoActual} compacto />
                    {prestamo.isPaid && (
                      <span className="inline-block mt-2 px-2 py-0.5 text-xs rounded-full bg-blue-100 text-blue-700">
                        Pagos completados
                      </span>
                    )}
                  </div>
                 <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">

  <button
    onClick={() => handleVerDetallesPrestamo(prestamo)}
    className="w-full sm:w-auto px-3 py-2 bg-blue-500 text-white rounded-lg text-sm hover:bg-blue-600"
  >
    Ver detalles
  </button>

  <button
    onClick={() => handleVerExpedientePrestamo(prestamo)}
    disabled={loadingExpediente}
    className="
      w-full
      sm:w-auto
      px-3
      py-2
      bg-indigo-600
      text-white
      rounded-lg
      text-sm
      hover:bg-indigo-700
      disabled:opacity-50
      disabled:cursor-not-allowed
    "
  >
    {loadingExpediente
      ? 'Cargando...'
      : 'Ver expediente'}
  </button>

</div>
                </div>
              ))}
              <div className="flex justify-center mt-6">
                <button onClick={handleBackToMainView} className="px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium">
                  Volver
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Edición de préstamos del socio */}
      {showEditPrestamosModal && selectedSocioForHistorial && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 md:p-6">
         <h3 className="text-xl font-bold text-slate-900 mb-4">
  Editar Préstamos de{' '}
  {selectedSocioForHistorial.nombre}{' '}
  {selectedSocioForHistorial.apellido_paterno}{' '}
  {selectedSocioForHistorial.apellido_materno || ''}
</h3>
          {loading && <p className="text-center text-slate-600">Cargando préstamos para edición...</p>}
          {error && !loading && <p className="text-center text-red-500">Error: {error}</p>}
          {!loading && !error && socioPrestamos.length === 0 && (
            <p className="text-center text-slate-600">Este socio no tiene préstamos registrados para editar.</p>
          )}
          {!loading && !error && socioPrestamos.length > 0 && (
            <div className="space-y-4">
              {socioPrestamos.map((prestamo) => (
                <div key={prestamo.id_prestamo} className="p-4 border border-slate-200 rounded-lg flex justify-between items-center">
                  <div>
                  <p className="font-medium text-slate-900">
  Préstamo No. {prestamo.numero_prestamo_socio} de{' '}
  {formatCurrency(prestamo.monto_solicitado)} solicitado el{' '}
  {formatFechaHoraSolicitud(
    prestamo.fecha_hora_solicitud,
    prestamo.fecha_solicitud
  )}
</p>
                    {!prestamo.canDelete && (
                      <p className="text-xs text-slate-500 mt-1">No se puede modificar ni cancelar: tiene pagos registrados o supera 7 días.</p>
                    )}
                  </div>
               <div className="flex flex-col sm:flex-row gap-2 mt-3 sm:mt-0">

  <button
    type="button"
    onClick={() =>
      abrirModificarCorrida(prestamo)
    }
    className={`px-4 py-2 bg-amber-500 text-white rounded-lg text-sm font-medium transition-colors ${
      prestamo.canEdit
        ? 'hover:bg-amber-600'
        : 'opacity-50 cursor-not-allowed'
    }`}
    disabled={!prestamo.canEdit}
  >
    Modificar corrida
  </button>

  <button
    type="button"
    onClick={() =>
      abrirCancelarPrestamo(prestamo)
    }
    className={`px-4 py-2 bg-red-600 text-white rounded-lg text-sm font-medium transition-colors ${
      prestamo.canDelete
        ? 'hover:bg-red-700'
        : 'opacity-50 cursor-not-allowed'
    }`}
    disabled={!prestamo.canDelete}
  >
    Cancelar préstamo
  </button>

</div>
                </div>
              ))}
              <div className="flex justify-center mt-6">
                <button onClick={handleBackToMainView} className="px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-colors font-medium">
                  Volver
                </button>
              </div>
            </div>
          )}
        </div>
      )}

{/* ====================================================== */}
{/* ============== MODAL EXPEDIENTE PRÉSTAMO ============ */}
{/* ====================================================== */}

{showExpedientePrestamo && expedientePrestamo && (
  <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-2 sm:p-4">

    <div className="bg-white w-full max-w-6xl max-h-[96vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">

      {/* ENCABEZADO */}
      <div className="flex items-start justify-between gap-3 p-4 md:p-6 border-b border-slate-200">

        <div>
          <h2 className="text-xl md:text-2xl font-bold text-slate-900">
  Expediente del Préstamo No.{' '}
  {expedientePrestamo.numero_prestamo_socio}
</h2>

          <p className="text-sm text-slate-500 mt-1">
            Información capturada al momento de la solicitud.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowExpedientePrestamo(false);
            setExpedientePrestamo(null);
            setEvaluacionExpediente(null);
            setAvalExpediente(null);
            setGarantiasExpediente([]);
          }}
          className="shrink-0 w-10 h-10 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center text-xl"
        >
          ×
        </button>

      </div>


      {/* CONTENIDO */}
      <div className="overflow-y-auto p-4 md:p-6 space-y-6">


        {/* ====================================================== */}
        {/* ================= RESUMEN PRÉSTAMO =================== */}
        {/* ====================================================== */}

        <section className="border border-slate-200 rounded-xl overflow-hidden">

          <div className="bg-slate-100 px-4 py-3">
            <h3 className="font-bold text-slate-900">
              Resumen del Préstamo
            </h3>
          </div>

          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

            <div>
              <p className="text-xs text-slate-500">
                ID Préstamo
              </p>
              <p className="font-semibold">
                {expedientePrestamo.id_prestamo || '—'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Monto solicitado
              </p>
              <p className="font-semibold">
                {formatCurrency(expedientePrestamo.monto_solicitado)}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Número de plazos
              </p>
              <p className="font-semibold">
                {expedientePrestamo.numero_plazos || '—'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Periodicidad
              </p>
              <p className="font-semibold uppercase">
                {expedientePrestamo.tipo_plazo || '—'}
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Interés por periodo
              </p>
              <p className="font-semibold">
                {expedientePrestamo.interes ?? '—'}%
              </p>
            </div>

            <div>
              <p className="text-xs text-slate-500">
                Fecha de solicitud
              </p>
              <p className="font-semibold">
             {formatFechaHoraSolicitud(
  expedientePrestamo.fecha_hora_solicitud,
  expedientePrestamo.fecha_solicitud
)}
              </p>
            </div>

          </div>

        </section>


        {/* ====================================================== */}
        {/* ================= PERFIL ECONÓMICO ==================== */}
        {/* ====================================================== */}

        <section className="border border-slate-200 rounded-xl overflow-hidden">

          <div className="bg-slate-100 px-4 py-3">
            <h3 className="font-bold text-slate-900">
              Perfil Económico
            </h3>
          </div>

          <div className="p-4 space-y-4">

            <div>
              <p className="text-xs text-slate-500">
                Fuente de ingresos
              </p>

              <p className="font-semibold">
                {expedientePrestamo.tipo_fuente_ingreso === 'EMPLEADO'
                  ? 'Empleado'
                  : expedientePrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO'
                  ? 'Negocio propio'
                  : '—'}
              </p>
            </div>


            {/* EMPLEADO */}
            {expedientePrestamo.tipo_fuente_ingreso === 'EMPLEADO' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

                <div>
                  <p className="text-xs text-slate-500">
                    Empresa
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.empleado_nombre_empresa || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Ocupación
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.empleado_ocupacion || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Tiempo trabajando
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.empleado_tiempo_anios || 0} años{' '}
                    {expedientePrestamo.empleado_tiempo_meses || 0} meses
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Tipo de contrato
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.empleado_tipo_contrato || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Ingreso mensual neto
                  </p>
                  <p className="font-medium">
                    {formatCurrency(
                      expedientePrestamo.empleado_ingreso_mensual_neto
                    )}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    ¿Comprueba ingresos?
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.empleado_comprueba_ingresos || '—'}
                  </p>
                </div>

                {expedientePrestamo.empleado_tipo_comprobante && (
                  <div>
                    <p className="text-xs text-slate-500">
                      Tipo de comprobante
                    </p>
                    <p className="font-medium">
                      {expedientePrestamo.empleado_tipo_comprobante}
                    </p>
                  </div>
                )}
                {currentUserRole === 'admin' && expedientePrestamo.empleado_tipo_comprobante &&
                  String(expedientePrestamo.empleado_comprueba_ingresos || '').toUpperCase() === 'SI' && (
                    <div className="col-span-full mt-2">
                      <ComprobantesIngresoPrestamo key={expedientePrestamo.id_prestamo}
                        idSocio={expedientePrestamo.id_socio} idPrestamo={expedientePrestamo.id_prestamo}
                        onVer={handleVerDocumentoPrestamo} />
                    </div>
                )}

              </div>
            )}


            {/* NEGOCIO PROPIO */}
            {expedientePrestamo.tipo_fuente_ingreso === 'NEGOCIO_PROPIO' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">

                <div>
                  <p className="text-xs text-slate-500">
                    Tipo de negocio
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.negocio_tipo || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Antigüedad
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.negocio_tiempo_anios || 0} años{' '}
                    {expedientePrestamo.negocio_tiempo_meses || 0} meses
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    ¿Es formal?
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.negocio_formal || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Número de empleados
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.negocio_num_empleados || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Gastos mensuales
                  </p>
                  <p className="font-medium">
                    {expedientePrestamo.negocio_gastos_mensuales || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Utilidad aproximada
                  </p>
                  <p className="font-medium">
                    {formatCurrency(
                      expedientePrestamo.negocio_utilidad_aproximada
                    )}
                  </p>
                </div>

              </div>
            )}

          </div>

        </section>


        {/* ====================================================== */}
        {/* =============== EVALUACIÓN CREDITICIA ================= */}
        {/* ====================================================== */}

        <section className="border border-slate-200 rounded-xl overflow-hidden">

          <div className="bg-indigo-50 px-4 py-3">
            <h3 className="font-bold text-indigo-900">
              Evaluación Crediticia
            </h3>
          </div>


          {!evaluacionExpediente ? (
            <div className="p-4 text-sm text-slate-500">
              Este préstamo no tiene evaluación crediticia registrada.
            </div>
          ) : (
            <div className="p-4 space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                <div>
                  <p className="text-xs text-slate-500">
                    Pago máximo sin atrasarse
                  </p>

                  <p className="font-semibold">
                    {formatCurrency(
                      evaluacionExpediente.capacidad_pago_monto
                    )}{' '}
                    /{' '}
                    {evaluacionExpediente.capacidad_pago_periodicidad || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    ¿El uso generará ingresos?
                  </p>

                  <p className="font-semibold">
                    {evaluacionExpediente.uso_generara_ingresos
                      ? 'Sí'
                      : 'No'}
                  </p>
                </div>

              </div>


              <div>
                <p className="text-xs text-slate-500">
                  ¿Para qué necesita el dinero?
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.destino_dinero || '—'}
                </p>
              </div>


              {evaluacionExpediente.tiempo_recuperacion && (
                <div>
                  <p className="text-xs text-slate-500">
                    Tiempo para recuperar la inversión
                  </p>

                  <p className="font-medium">
                    {evaluacionExpediente.tiempo_recuperacion}
                  </p>
                </div>
              )}


              <div>
                <p className="text-xs text-slate-500">
                  ¿Qué pasaría si el negocio, plan o proyecto no funciona?
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.riesgo_si_no_funciona || '—'}
                </p>
              </div>


              <div>
                <p className="text-xs text-slate-500">
                  Otros ingresos
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.otros_ingresos || '—'}
                </p>
              </div>


              <div>
                <p className="text-xs text-slate-500">
                  ¿Qué haría si no puede pagar una mensualidad?
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.accion_si_no_puede_pagar || '—'}
                </p>
              </div>


              <div>
                <p className="text-xs text-slate-500">
                  ¿Qué pasaría si deja de recibir dinero un mes?
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.accion_si_sin_ingresos_mes || '—'}
                </p>
              </div>


              <div>
                <p className="text-xs text-slate-500">
                  Si hoy tuviera una emergencia fuerte, ¿cómo la resolvería?
                </p>

                <p className="font-medium whitespace-pre-wrap">
                  {evaluacionExpediente.accion_emergencia_fuerte || '—'}
                </p>
              </div>


              <div className="border-2 border-amber-300 bg-amber-50 rounded-xl p-4">

                <p className="text-xs font-bold uppercase text-amber-700">
                  Fuente principal de pago
                </p>

                <p className="text-sm font-bold text-slate-900 mt-1">
                  Explíqueme exactamente de dónde saldrá el dinero para pagar este préstamo
                </p>

                <p className="mt-2 whitespace-pre-wrap text-slate-800">
                  {evaluacionExpediente.fuente_pago_prestamo || '—'}
                </p>

              </div>

            </div>
          )}

        </section>


        {/* ====================================================== */}
        {/* ======================= AVAL ========================== */}
        {/* ====================================================== */}

        <section className="border border-slate-200 rounded-xl overflow-hidden">

          <div className="bg-slate-100 px-4 py-3">
            <h3 className="font-bold text-slate-900">
              Aval
            </h3>
          </div>


          {!avalExpediente ? (
            <div className="p-4 text-sm text-slate-500">
              Este préstamo no tiene Aval registrado.
            </div>
          ) : (
            <div className="p-4 space-y-4">

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">

                <div>
                  <p className="text-xs text-slate-500">Nombre</p>
                  <p className="font-semibold">
                    {avalExpediente.nombre || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Edad</p>
                  <p className="font-semibold">
                    {avalExpediente.edad || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">Celular</p>
                  <p className="font-semibold">
                    {avalExpediente.celular || '—'}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-500">
                    Ocupación
                  </p>
                  <p className="font-semibold">
                    {avalExpediente.ocupacion || '—'}
                  </p>
                </div>

              </div>


              <div>
                <p className="text-xs text-slate-500">
                  Domicilio
                </p>

                <p className="font-medium">
                  {[
                    avalExpediente.domicilio_calle,
                    avalExpediente.domicilio_numero,
                    avalExpediente.domicilio_edificio,
                    avalExpediente.domicilio_colonia,
                    avalExpediente.domicilio_municipio,
                    avalExpediente.domicilio_estado,
                    avalExpediente.domicilio_cp,
                    avalExpediente.domicilio_pais,
                  ]
                    .filter(Boolean)
                    .join(', ') || '—'}
                </p>
              </div>
{avalExpediente.identificacion_path && (
  <div className="pt-2">
    <button
      type="button"
      onClick={() =>
        handleVerDocumentoPrestamo(
          avalExpediente.identificacion_path
        )
      }
      disabled={
        abriendoDocumento ===
        avalExpediente.identificacion_path
      }
      className="
        w-full
        sm:w-auto
        px-4
        py-3
        sm:py-2
        bg-indigo-600
        text-white
        rounded-xl
        hover:bg-indigo-700
        disabled:opacity-50
        disabled:cursor-not-allowed
        font-medium
        text-sm
      "
    >
      {abriendoDocumento === avalExpediente.identificacion_path
        ? 'Abriendo...'
        : '📄 Ver documento'}
    </button>
  </div>
)}
            </div>
          )}

        </section>


        {/* ====================================================== */}
        {/* ===================== GARANTÍAS ======================= */}
        {/* ====================================================== */}

        <section className="border border-slate-200 rounded-xl overflow-hidden">

          <div className="bg-slate-100 px-4 py-3">
            <h3 className="font-bold text-slate-900">
              Garantías
            </h3>
          </div>


          {garantiasExpediente.length === 0 ? (
            <div className="p-4 text-sm text-slate-500">
              Este préstamo no tiene garantías registradas.
            </div>
          ) : (
            <div className="p-4 space-y-4">

              {garantiasExpediente.map((garantia) => (

                <div
                  key={garantia.id_garantia}
                  className="border border-slate-200 rounded-xl p-4"
                >

                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">

                    <div>
                      <p className="text-xs text-slate-500">
                        Tipo de garantía
                      </p>

                      <h4 className="font-bold text-slate-900">
                        {garantia.tipo_garantia || '—'}
                      </h4>
                    </div>

                    <span className="inline-flex self-start px-3 py-1 rounded-full bg-indigo-100 text-indigo-700 text-xs font-semibold">
                      {garantia.pertenece_a || '—'}
                    </span>

                  </div>


                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

                    <div>
                      <p className="text-xs text-slate-500">
                        Descripción
                      </p>

                      <p className="font-medium">
                        {garantia.descripcion || '—'}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-slate-500">
                        Valor estimado
                      </p>

                      <p className="font-semibold">
                        {formatCurrency(garantia.valor_estimado)}
                      </p>
                    </div>

                  </div>


                  {/* PROPIEDAD */}
                  {garantia.tipo_garantia === 'PROPIEDAD' && (
                    <div className="mt-4 space-y-3">

                      <div>
                        <p className="text-xs text-slate-500">
                          Tipo de propiedad
                        </p>

                        <p className="font-medium">
                          {garantia.propiedad_tipo || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Dirección
                        </p>

                        <p className="font-medium">
                          {[
                            garantia.propiedad_calle,
                            garantia.propiedad_numero,
                            garantia.propiedad_edificio,
                            garantia.propiedad_colonia,
                            garantia.propiedad_municipio,
                            garantia.propiedad_estado,
                            garantia.propiedad_cp,
                            garantia.propiedad_pais,
                          ]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Documentación
                        </p>

                        <p className="font-medium">
                          {garantia.propiedad_documentacion || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Gravámenes
                        </p>

                        <p className="font-medium">
                          {garantia.propiedad_gravamenes || '—'}
                        </p>
                      </div>

{garantia.documento_path && (
  <div className="pt-2">
    <button
      type="button"
      onClick={() =>
        handleVerDocumentoPrestamo(
          garantia.documento_path
        )
      }
      disabled={
        abriendoDocumento === garantia.documento_path
      }
      className="
        w-full
        sm:w-auto
        px-4
        py-3
        sm:py-2
        bg-indigo-600
        text-white
        rounded-xl
        hover:bg-indigo-700
        disabled:opacity-50
        disabled:cursor-not-allowed
        font-medium
        text-sm
      "
    >
      {abriendoDocumento === garantia.documento_path
        ? 'Abriendo...'
        : '📄 Ver documento'}
    </button>
  </div>
)}
                          
                    </div>
                  )}


                  {/* VEHÍCULO */}
                  {garantia.tipo_garantia === 'VEHICULO' && (
                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">

                      <div>
                        <p className="text-xs text-slate-500">
                          Marca
                        </p>
                        <p className="font-medium">
                          {garantia.vehiculo_marca || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Modelo
                        </p>
                        <p className="font-medium">
                          {garantia.vehiculo_modelo || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Año
                        </p>
                        <p className="font-medium">
                          {garantia.vehiculo_anio || '—'}
                        </p>
                      </div>

                      <div>
                        <p className="text-xs text-slate-500">
                          Documentación
                        </p>
                        <p className="font-medium">
                          {garantia.vehiculo_documentacion || '—'}
                        </p>
                      </div>

                      <div className="sm:col-span-2">
                        <p className="text-xs text-slate-500">
                          Gravámenes / préstamos pendientes
                        </p>
                        <p className="font-medium">
                          {garantia.vehiculo_gravamenes || '—'}
                        </p>
                      </div>
{garantia.documento_path && (
  <div className="sm:col-span-2 pt-2">
    <button
      type="button"
      onClick={() =>
        handleVerDocumentoPrestamo(
          garantia.documento_path
        )
      }
      disabled={
        abriendoDocumento === garantia.documento_path
      }
      className="
        w-full
        sm:w-auto
        px-4
        py-3
        sm:py-2
        bg-indigo-600
        text-white
        rounded-xl
        hover:bg-indigo-700
        disabled:opacity-50
        disabled:cursor-not-allowed
        font-medium
        text-sm
      "
    >
      {abriendoDocumento === garantia.documento_path
        ? 'Abriendo...'
        : '📄 Ver documento'}
    </button>
  </div>
)}
                    </div>
                  )}


                  {/* OTRO */}
                  {garantia.tipo_garantia === 'OTRO' && (
                    <div className="mt-4">

                      <p className="text-xs text-slate-500">
                        Tipo de activo
                      </p>

                      <p className="font-medium">
                        {garantia.otro_tipo || '—'}
                      </p>

                      <p className="text-xs text-slate-500 mt-3">
                        Descripción
                      </p>

                      <p className="font-medium whitespace-pre-wrap">
                        {garantia.otro_descripcion || '—'}
                      </p>

                    </div>
                  )}

                </div>

              ))}

            </div>
          )}

        </section>


      </div>


      {/* PIE */}
      <div className="border-t border-slate-200 p-4 flex justify-end">

        <button
          type="button"
          onClick={() => {
            setShowExpedientePrestamo(false);
            setExpedientePrestamo(null);
            setEvaluacionExpediente(null);
            setAvalExpediente(null);
            setGarantiasExpediente([]);
          }}
          className="w-full sm:w-auto px-5 py-2.5 bg-slate-800 text-white rounded-xl hover:bg-slate-900 font-medium"
        >
          Cerrar
        </button>

      </div>

    </div>

  </div>
)}

{/* ====================================================== */}
{/* ===== VISOR DOCUMENTOS PRÉSTAMO - MÓVIL ============= */}
{/* ====================================================== */}

{previewDocumentoPrestamo && (
  <div
    className="
      fixed
      inset-0
      bg-black/80
      z-[9999]
      flex
      items-center
      justify-center
      p-2
      sm:p-4
    "
  >

    <div
      className="
        bg-white
        rounded-2xl
        shadow-2xl
        w-full
        h-[94vh]
        max-w-5xl
        relative
        overflow-hidden
        flex
        flex-col
      "
    >

      {/* ENCABEZADO */}
      <div className="flex items-center justify-between p-3 border-b border-slate-200">

        <div>
          <p className="font-bold text-slate-900">
            Documento
          </p>

          <p className="text-xs text-slate-500">
            Expediente del préstamo
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setPreviewDocumentoPrestamo(null)
          }
          className="
            w-10
            h-10
            rounded-full
            bg-red-600
            text-white
            font-bold
            text-lg
            flex
            items-center
            justify-center
          "
        >
          ✕
        </button>

      </div>


      {/* CONTENIDO */}
      <div className="flex-1 overflow-hidden">

        {previewDocumentoPrestamo.type === 'image' && (
          <div className="w-full h-full flex items-center justify-center bg-slate-100 p-3">

            <ProtectedImage
              src={previewDocumentoPrestamo.url}
              alt="Documento"
              className="
                max-w-full
                max-h-full
                object-contain
              "
            />

          </div>
        )}


        {previewDocumentoPrestamo.type === 'pdf' && (
          <ProtectedFrame
            src={previewDocumentoPrestamo.url}
            title="Documento del préstamo"
            className="w-full h-full border-0"
          />
        )}

      </div>


      {/* PIE MÓVIL */}
      <div className="p-3 border-t border-slate-200">

        <button
          type="button"
          onClick={() =>
            setPreviewDocumentoPrestamo(null)
          }
          className="
            w-full
            px-4
            py-3
            bg-slate-900
            text-white
            rounded-xl
            font-medium
          "
        >
          Regresar al expediente
        </button>

      </div>

    </div>

  </div>
)}

    {/* Modal de Detalles */}
{showDetailsModal && selectedPrestamo && (
  <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-3 md:p-4 z-50">
    <div className="bg-white rounded-2xl shadow-xl w-full max-w-6xl max-h-[94vh] overflow-hidden">
      {/* Encabezado */}
      <div className="flex items-start justify-between gap-3 p-4 md:p-6 border-b border-slate-200">
        <div>
         <h3 className="text-lg md:text-xl font-bold text-slate-900">
  Historial de Pagos del Préstamo No.{' '}
  {selectedPrestamo.numero_prestamo_socio}
</h3>

          <p className="text-sm text-slate-500 mt-1">
            Monto original:{' '}
            {formatCurrency(
              selectedPrestamo.monto_solicitado
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={handleBackToListadoPrestamos}
          className="shrink-0 px-3 py-2 bg-slate-100 text-slate-700 rounded-lg hover:bg-slate-200"
        >
          Cerrar
        </button>
      </div>

      <div className="p-4 md:p-6 max-h-[78vh] overflow-y-auto">
        {loading && (
          <p className="text-center text-slate-600">
            Cargando historial de pagos...
          </p>
        )}

        {error && !loading && (
          <p className="text-center text-red-500">
            Error: {error}
          </p>
        )}

        {!loading && !error && <SaldoPrestamo saldo={selectedPrestamo.saldoActual} />}

        {!loading &&
          !error &&
          historialPagosPrestamo.length === 0 && (
            <p className="text-center text-slate-600">
              Aún no hay pagos registrados para este préstamo.
            </p>
          )}

        {!loading &&
          !error &&
          historialPagosPrestamo.length > 0 && (
            <>
              {/* ================= MÓVIL ================= */}
              <div className="md:hidden space-y-3">
                {historialPagosPrestamo.map(
                  (pago) => {
                    const pagado =
                      String(
                        pago.estatus || ''
                      ).toLowerCase() === 'pagado';

                  const programada =
  pago.fecha_programada
    ? formatFechaSolo(pago.fecha_programada)
    : '';

const fechaShow =
  pago.fecha_hora_pago
    ? `${
        convertirFechaHoraLocal(
          pago.fecha_hora_pago
        ).fecha
      } ${
        convertirFechaHoraLocal(
          pago.fecha_hora_pago
        ).hora
      }`
    : programada;

                    return (
                      <div
                        key={pago.id_pago}
                        className={`border rounded-xl p-4 space-y-3 ${esCompensacionPago(pago)?'bg-red-50 border-red-200':'bg-slate-50 border-slate-200'}`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              No. Pago
                            </p>

                           <p className="font-bold text-slate-900">
  {pago.clase_pago==='abono_parcial'?nombreCuota(pago):etiquetaPago(pago)}
</p>
                          </div>

                          <EstadoOrigenPago pago={pago}/>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Fecha
                          </p>

                          <p className="font-medium text-slate-900">
                            {fechaShow || '—'}
                          </p>
                        </div>

                        {currentUserRole === 'admin' && pagado && <div>
                          <p className="text-xs text-slate-500">Registrado por</p>
                          <p className="font-medium text-slate-900">{responsablePagoPrestamo(pago.id_pago)}</p>
                        </div>}

                        <div>
                          <p className="text-xs text-slate-500">
                            Monto programado
                          </p>

                          <p className="text-lg font-bold text-blue-600">
                            {formatCurrency(
                              pago.monto_pago
                            )}
                          </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <p className="text-xs text-slate-500">
                              Pagado
                            </p>

                            <p className="font-medium text-slate-900">
                              {pago.monto_pagado != null
                                ? formatCurrency(
                                    pago.monto_pagado
                                  )
                                : '—'}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-slate-500">
                              Interés
                            </p>

                            <p className="font-medium text-slate-900">
                              {pago.interes_pagado !=
                              null
                                ? formatCurrency(
                                    pago.interes_pagado
                                  )
                                : '—'}
                            </p>
                          </div>
                        </div>

                        <div>
                          <p className="text-xs text-slate-500">
                            Capital
                          </p>

                          <p className="font-medium text-slate-900">
                            {pago.capital_pagado != null
                              ? formatCurrency(
                                  pago.capital_pagado
                                )
                              : '—'}
                          </p>
                        </div>

                        {!pagado && (
                          <button
                            type="button"
                            onClick={() =>
                              abrirPagoDesdePrestamo(
                                pago
                              )
                            }
                            className="w-full px-4 py-2.5 bg-emerald-600 text-white rounded-lg font-medium hover:bg-emerald-700"
                          >
                            Pagar
                          </button>
                        )}
                      </div>
                    );
                  }
                )}
              </div>

              {/* ================= WEB ================= */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className="text-left py-3 px-3">
  No. Pago
</th>

                      <th className="text-left py-3 px-3">
                        Fecha
                      </th>

                      <th className="text-left py-3 px-3">
                        Programado
                      </th>

                      <th className="text-left py-3 px-3">
                        Pagado
                      </th>

                      <th className="text-left py-3 px-3">
                        Interés
                      </th>

                      <th className="text-left py-3 px-3">
                        Capital
                      </th>

                      <th className="text-left py-3 px-3">
                        Estatus
                      </th>

                      {currentUserRole === 'admin' && <th className="text-left py-3 px-3">Registrado por</th>}
                      <th className="text-left py-3 px-3">
                        Acción
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {historialPagosPrestamo.map(
                      (pago) => {
                        const pagado =
                          String(
                            pago.estatus || ''
                          ).toLowerCase() ===
                          'pagado';

                       const programada =
  pago.fecha_programada
    ? formatFechaSolo(pago.fecha_programada)
    : '';

const fechaShow =
  pago.fecha_hora_pago
    ? `${
        convertirFechaHoraLocal(
          pago.fecha_hora_pago
        ).fecha
      } ${
        convertirFechaHoraLocal(
          pago.fecha_hora_pago
        ).hora
      }`
    : programada;

                        return (
                          <tr
                            key={pago.id_pago}
                            className={`border-b border-slate-100 ${esCompensacionPago(pago)?'bg-red-50':'hover:bg-slate-50'}`}
                          >
                            <td className="py-3 px-3">
                              {pago.clase_pago==='abono_parcial'?nombreCuota(pago):etiquetaPago(pago)}
                            </td>

                            <td className="py-3 px-3">
                              {fechaShow || '—'}
                            </td>

                            <td className="py-3 px-3">
                              {formatCurrency(
                                pago.monto_pago
                              )}
                            </td>

                            <td className="py-3 px-3">
                              {pago.monto_pagado != null
                                ? formatCurrency(
                                    pago.monto_pagado
                                  )
                                : '—'}
                            </td>

                            <td className="py-3 px-3">
                              {pago.interes_pagado !=
                              null
                                ? formatCurrency(
                                    pago.interes_pagado
                                  )
                                : '—'}
                            </td>

                            <td className="py-3 px-3">
                              {pago.capital_pagado != null
                                ? formatCurrency(
                                    pago.capital_pagado
                                  )
                                : '—'}
                            </td>

                            <td className="py-3 px-3">
                              <EstadoOrigenPago pago={pago}/>
                            </td>

                            {currentUserRole === 'admin' && <td className="py-3 px-3 min-w-[150px]">{pagado ? responsablePagoPrestamo(pago.id_pago) : '—'}</td>}
                            <td className="py-3 px-3">
                              {!pagado ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    abrirPagoDesdePrestamo(
                                      pago
                                    )
                                  }
                                  className="px-3 py-2 bg-emerald-600 text-white rounded-lg text-sm hover:bg-emerald-700"
                                >
                                  Pagar
                                </button>
                              ) : (
                                <span className="text-slate-400">
                                  —
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>
              </div>
            </>
          )}

        <div className="flex justify-end mt-6">
          <button
            type="button"
            onClick={handleBackToListadoPrestamos}
            className="w-full md:w-auto px-5 py-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 font-medium"
          >
            Volver
          </button>
        </div>
      </div>
    </div>
  </div>
)}

{/* MODAL: REALIZAR PAGO DESDE PRÉSTAMOS */}
{showPagoPrestamoModal && !showConfirmPagoPrestamo &&
  pagoPrestamoTarget && (
    <div className="fixed inset-0 bg-black/50 z-[60] flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-xl p-5 max-h-[92vh] overflow-y-auto">
        <h3 className="text-lg font-semibold mb-4">
          Realizar pago — #
          {pagoPrestamoTarget.numero_pago}
        </h3>
        <button type="button" className="mb-3 px-3 py-2 rounded-lg bg-teal-50 text-teal-800 font-medium" onClick={()=>setCompPrestamo(true)}>Pagar con saldo de ahorro</button>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-slate-700 mb-1">
              Monto a pagar
            </label>

            <CampoMontoPrestamo
              className="w-full px-3 py-2 border rounded-lg"
              valor={montoPagoPrestamo}
              onChange={(valor) =>
                setMontoPagoPrestamo(
                  valor
                )
              }
            />
          </div>

          <div>
            <p className="text-sm text-slate-700 mb-2">
              Seleccione la forma de pago
            </p>

            <div className="flex flex-col sm:flex-row gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="forma_pago_prestamo"
                  value="Efectivo"
                  checked={
                    formaPagoPrestamo ===
                    'Efectivo'
                  }
                  onChange={(e) => {
                    setFormaPagoPrestamo(
                      e.target.value
                    );

                    setFormaPagoPrestamoError(
                      ''
                    );
                  }}
                />

                Efectivo
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="forma_pago_prestamo"
                  value="Transferencia"
                  checked={
                    formaPagoPrestamo ===
                    'Transferencia'
                  }
                  onChange={(e) => {
                    setFormaPagoPrestamo(
                      e.target.value
                    );

                    setFormaPagoPrestamoError(
                      ''
                    );
                  }}
                />

                Transferencia
              </label>
            </div>

            {formaPagoPrestamoError && (
              <p className="text-red-600 text-sm mt-1">
                {formaPagoPrestamoError}
              </p>
            )}
          </div>

          <div>
            <p className="text-sm text-slate-700 mb-2">
              Multa por hoja
            </p>

            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="multa_prestamo"
                  value="no"
                  checked={
                    multaHojaPrestamo === 'no'
                  }
                  onChange={(e) => {
                    setMultaHojaPrestamo(
                      e.target.value
                    );

                    setMontoMultaPrestamo('');
                  }}
                />

                No
              </label>

              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="multa_prestamo"
                  value="si"
                  checked={
                    multaHojaPrestamo === 'si'
                  }
                  onChange={(e) =>
                    setMultaHojaPrestamo(
                      e.target.value
                    )
                  }
                />

                Sí
              </label>
            </div>

            {multaHojaPrestamo === 'si' && (
              <CampoMontoPrestamo
                className="w-full mt-3 px-3 py-2 border rounded-lg"
                placeholder="Monto de la multa"
                valor={montoMultaPrestamo}
                onChange={(valor) =>
                  setMontoMultaPrestamo(
                    valor
                  )
                }
              />
            )}
          </div>

          <div>
            <label className="block text-sm text-slate-700 mb-1">
              Nota (opcional)
            </label>

            <textarea
              rows="3"
              className="w-full px-3 py-2 border rounded-lg"
              value={notaPagoPrestamo}
              onChange={(e) =>
                setNotaPagoPrestamo(
                  e.target.value
                )
              }
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2">
            <button
              type="button"
              className="w-full sm:w-auto px-4 py-2 bg-slate-100 rounded-lg"
              onClick={() => {
                setShowPagoPrestamoModal(
                  false
                );

                setPagoPrestamoTarget(null);
              }}
            >
              Cancelar
            </button>

            <button
              type="button"
              className="w-full sm:w-auto px-4 py-2 bg-emerald-600 text-white rounded-lg"
              onClick={validarPagoDesdePrestamo}
            >
              Aplicar pago
            </button>
          </div>
        </div>
      </div>
    </div>
  )}

{compPrestamo&&selectedPrestamo&&selectedSocioForHistorial&&<CompensacionAhorroModal socio={selectedSocioForHistorial} prestamoInicial={selectedPrestamo.id_prestamo} montoInicial={montoPagoPrestamo}
 alCerrar={()=>setCompPrestamo(false)} alAplicar={()=>{setShowPagoPrestamoModal(false);setPagoPrestamoTarget(null);handleVerDetallesPrestamo(selectedPrestamo);fetchGlobalPrestamoStats();}}/>}
{/* DISTRIBUCIÓN Y CONFIRMACIÓN DEL PAGO */}
{showConfirmPagoPrestamo && (
  <DistribuirPagoIntereses monto={montoPagoPrestamo} prestamo={selectedPrestamo} cuota={pagoPrestamoTarget}
    onCancelar={() => setShowConfirmPagoPrestamo(false)}
    onConfirmar={confirmarPagoDesdePrestamo} guardando={guardandoPagoPrestamo} />
)}

      {/* === MODAL: Registrar nuevo préstamo === */}
      {showAddPrestamoModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl w-full max-w-2xl shadow-xl max-h-[94vh] overflow-y-auto">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="text-lg font-semibold">Registrar nuevo préstamo</h3>
              <button
                className="px-3 py-1 rounded-lg bg-slate-100"
                onClick={() => { setShowAddPrestamoModal(false); resetNuevoPrestamo(); }}
                disabled={submitting}
              >
                Cerrar
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Socio */}
              <div>
                <label className="block text-sm text-slate-700 mb-1">Socio</label>
                <SelectorSocioNuevoPrestamo
                  valor={newPrestamo.id_socio}
                  onChange={cargarDatosPrestamoAnterior}
                  disabled={submitting}
                  socioFijo={!!idSocio}
                />
              </div>

{cargandoDatosPrevios && (
  <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-700 text-sm">
    Cargando información del préstamo vigente...
  </div>
)}

{!cargandoDatosPrevios && prestamoBaseAnterior && (
  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-300">
    <p className="font-semibold text-emerald-800">
      Información precargada
    </p>

    <p className="text-sm text-emerald-700 mt-1">
      Se cargaron los datos del Préstamo No.{' '}
      {prestamoBaseAnterior.numero_prestamo_socio}.
      Revise la entrevista con el socio y modifique únicamente
      la información que haya cambiado.
    </p>
  </div>
)}

{/* ================= INFORMACIÓN LABORAL ================= */}
<div className="border-t border-slate-200 pt-4">

  <label className="block text-sm font-semibold text-slate-700 mb-2">
    ¿Es empleado o tiene negocio propio?
  </label>

  <select
    value={newPrestamo.tipo_fuente_ingreso}
    onChange={(e) => {
      const value = e.target.value;

      setNewPrestamo((p) => ({
        ...p,
        tipo_fuente_ingreso: value,
      }));
    }}
    className="w-full px-3 py-2 border rounded-lg"
  >
    <option value="">
      Seleccione una opción...
    </option>

    <option value="EMPLEADO">
      Empleado
    </option>

    <option value="NEGOCIO_PROPIO">
      Negocio propio
    </option>
  </select>
</div>


{/* ====================================================== */}
{/* ===================== EMPLEADO ======================= */}
{/* ====================================================== */}

{newPrestamo.tipo_fuente_ingreso === 'EMPLEADO' && (
  <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50">

    <h4 className="font-semibold text-slate-900">
      Información laboral
    </h4>


    {/* NOMBRE EMPRESA */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Nombre de la empresa?
      </label>

      <input
        type="text"
        value={newPrestamo.empleado_nombre_empresa}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            empleado_nombre_empresa: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
        placeholder="Nombre de la empresa"
      />
    </div>


    {/* DIRECCIÓN EMPRESA */}
    <div>
      <h5 className="font-semibold text-slate-800 mb-3">
        Dirección de la empresa
      </h5>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

        <input
          type="text"
          placeholder="Calle"
          value={newPrestamo.empleado_empresa_calle}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_calle: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Número"
          value={newPrestamo.empleado_empresa_numero}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_numero: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Edificio (opcional)"
          value={newPrestamo.empleado_empresa_edificio}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_edificio: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Colonia"
          value={newPrestamo.empleado_empresa_colonia}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_colonia: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />


        <select
          value={newPrestamo.empleado_empresa_estado}
          onChange={(e) => {
            const estado = e.target.value;

            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_estado: estado,
              empleado_empresa_municipio: estado === p.empleado_empresa_estado ? p.empleado_empresa_municipio : '',
              empleado_empresa_pais:
                estado === 'EXTRANJERO'
                  ? p.empleado_empresa_pais
                  : '',
            }));
          }}
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Estado</option>

          {ESTADOS_MEXICO.map((estado) => (
            <option key={estado} value={estado}>
              {estado}
            </option>
          ))}

          <option value="EXTRANJERO">
            Extranjero
          </option>
        </select>


        {newPrestamo.empleado_empresa_estado ===
          'EXTRANJERO' && (
          <input
            type="text"
            placeholder="País"
            value={newPrestamo.empleado_empresa_pais}
            onChange={(e) =>
              setNewPrestamo((p) => ({
                ...p,
                empleado_empresa_pais: e.target.value,
              }))
            }
            className="px-3 py-2 border rounded-lg"
          />
        )}


        <SelectorMunicipioPrestamo
          key={newPrestamo.empleado_empresa_estado}
          estado={newPrestamo.empleado_empresa_estado}
          valor={newPrestamo.empleado_empresa_municipio}
          etiqueta="Alcaldía o Municipio"
          onChange={(valor) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_municipio: valor,
            }))
          }
        />

        <input
          type="text"
          inputMode="numeric"
          placeholder="Código Postal"
          value={newPrestamo.empleado_empresa_cp}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_cp:
                e.target.value.replace(/\D/g, '').slice(0, 5),
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Entre Calles"
          value={newPrestamo.empleado_empresa_entre_calles}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_entre_calles: e.target.value,
            }))
          }
          className="md:col-span-2 px-3 py-2 border rounded-lg"
        />

        <textarea
          rows="2"
          placeholder="Referencias del domicilio"
          value={newPrestamo.empleado_empresa_referencias}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_empresa_referencias: e.target.value,
            }))
          }
          className="md:col-span-2 px-3 py-2 border rounded-lg"
        />

      </div>
    </div>


    {/* OCUPACIÓN */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Ocupación actual?
      </label>

      <input
        type="text"
        value={newPrestamo.empleado_ocupacion}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            empleado_ocupacion: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      />
    </div>


    {/* TIEMPO TRABAJANDO */}
    <div>
      <label className="block text-sm text-slate-700 mb-2">
        ¿Cuánto tiempo lleva trabajando ahí?
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        <select
          value={newPrestamo.empleado_tiempo_anios}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_tiempo_anios: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Años</option>

          {Array.from({ length: 50 }, (_, i) => i + 1).map(
            (n) => (
              <option key={n} value={n}>
                {n} años
              </option>
            )
          )}
        </select>

        <select
          value={newPrestamo.empleado_tiempo_meses}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_tiempo_meses: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Meses</option>

          {Array.from({ length: 11 }, (_, i) => i + 1).map(
            (n) => (
              <option key={n} value={n}>
                {n} meses
              </option>
            )
          )}
        </select>

      </div>
    </div>


    {/* CONTRATO */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Tiene contrato fijo o temporal?
      </label>

      <SelectorOpcionPrestamo
        opciones={TIPOS_CONTRATO_PRESTAMO}
        valor={newPrestamo.empleado_tipo_contrato}
        etiqueta="¿Tiene contrato fijo o temporal?"
        onChange={(valor) =>
          setNewPrestamo((p) => ({
            ...p,
            empleado_tipo_contrato: valor,
          }))
        }
      />
    </div>


    {/* INGRESO */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        Ingreso mensual neto
      </label>

      <p className="text-xs text-slate-500 mb-2">
        Después de deducciones, descuentos, créditos, etc.
      </p>

      <div className="relative">
        <CampoMontoPrestamo
          valor={newPrestamo.empleado_ingreso_mensual_neto}
          onChange={(valor) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_ingreso_mensual_neto: valor,
            }))
          }
          className="w-full px-3 py-2 border rounded-lg"
          placeholder="$0.00"
        />
      </div>
    </div>


    {/* COMPROBANTE */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Puede comprobar ingresos?
      </label>

      <select
        value={newPrestamo.empleado_comprueba_ingresos}
        onChange={(e) => {
          const value = e.target.value;

          setNewPrestamo((p) => ({
            ...p,
            empleado_comprueba_ingresos: value,
            empleado_tipo_comprobante:
              value === 'SI'
                ? p.empleado_tipo_comprobante
                : '',
          }));
        }}
        className="w-full px-3 py-2 border rounded-lg"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>


    {newPrestamo.empleado_comprueba_ingresos === 'SI' && (
      <div>
        <label className="block text-sm text-slate-700 mb-1">
          Tipo de comprobante
        </label>

        <SelectorOpcionPrestamo
          opciones={TIPOS_COMPROBANTE_PRESTAMO}
          valor={newPrestamo.empleado_tipo_comprobante}
          etiqueta="Tipo de comprobante"
          onChange={(valor) =>
            setNewPrestamo((p) => ({
              ...p,
              empleado_tipo_comprobante: valor,
            }))
          }
        />
        {!!newPrestamo.empleado_tipo_comprobante.trim() && (
          <div className="mt-3 p-3 rounded-xl border border-slate-200 bg-white space-y-2">
            <div className="flex flex-wrap gap-2 items-center justify-between">
              <label className="text-sm font-medium text-slate-700">Adjuntar comprobante de ingresos (opcional)</label>
              <span className={'text-xs font-medium px-2 py-1 rounded-full ' + (archivoComprobanteIngreso ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800')}>
                {archivoComprobanteIngreso ? 'Archivo seleccionado' : 'Pendiente'}
              </span>
            </div>
            <SelectorComprobanteIngreso
              key={String(newPrestamo.id_socio) + ':' + newPrestamo.empleado_tipo_comprobante}
              archivo={archivoComprobanteIngreso} onChange={setArchivoComprobanteIngreso} disabled={submitting || cargandoDatosPrevios}
            />
            {!archivoComprobanteIngreso && <p className="text-xs text-amber-800">Puedes continuar sin adjuntar; se marcará como pendiente en el socio.</p>}
          </div>
        )}
      </div>
    )}

  </div>
)}


{/* ====================================================== */}
{/* ================= NEGOCIO PROPIO ====================== */}
{/* ====================================================== */}

{newPrestamo.tipo_fuente_ingreso ===
  'NEGOCIO_PROPIO' && (
  <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50">

    <h4 className="font-semibold text-slate-900">
      Información del negocio
    </h4>


    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Qué tipo de negocio tiene?
      </label>

      <input
        type="text"
        value={newPrestamo.negocio_tipo}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            negocio_tipo: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      />
    </div>


    {/* TIEMPO NEGOCIO */}
    <div>
      <label className="block text-sm text-slate-700 mb-2">
        ¿Cuánto tiempo lleva con el negocio?
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

        <select
          value={newPrestamo.negocio_tiempo_anios}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_tiempo_anios: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Años</option>

          {Array.from({ length: 50 }, (_, i) => i + 1).map(
            (n) => (
              <option key={n} value={n}>
                {n} años
              </option>
            )
          )}
        </select>

        <select
          value={newPrestamo.negocio_tiempo_meses}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_tiempo_meses: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Meses</option>

          {Array.from({ length: 11 }, (_, i) => i + 1).map(
            (n) => (
              <option key={n} value={n}>
                {n} meses
              </option>
            )
          )}
        </select>

      </div>
    </div>


    {/* DOMICILIO NEGOCIO */}
    <div>
      <h5 className="font-semibold text-slate-800 mb-3">
        Domicilio del Negocio
      </h5>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

        <input
          type="text"
          placeholder="Calle"
          value={newPrestamo.negocio_calle}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_calle: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Número"
          value={newPrestamo.negocio_numero}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_numero: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Edificio (opcional)"
          value={newPrestamo.negocio_edificio}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_edificio: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Colonia"
          value={newPrestamo.negocio_colonia}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_colonia: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />


        <select
          value={newPrestamo.negocio_estado}
          onChange={(e) => {
            const estado = e.target.value;

            setNewPrestamo((p) => ({
              ...p,
              negocio_estado: estado,
              negocio_municipio: estado === p.negocio_estado ? p.negocio_municipio : '',
              negocio_pais:
                estado === 'EXTRANJERO'
                  ? p.negocio_pais
                  : '',
            }));
          }}
          className="px-3 py-2 border rounded-lg"
        >
          <option value="">Estado</option>

          {ESTADOS_MEXICO.map((estado) => (
            <option key={estado} value={estado}>
              {estado}
            </option>
          ))}

          <option value="EXTRANJERO">
            Extranjero
          </option>
        </select>


        {newPrestamo.negocio_estado === 'EXTRANJERO' && (
          <input
            type="text"
            placeholder="País"
            value={newPrestamo.negocio_pais}
            onChange={(e) =>
              setNewPrestamo((p) => ({
                ...p,
                negocio_pais: e.target.value,
              }))
            }
            className="px-3 py-2 border rounded-lg"
          />
        )}


        <SelectorMunicipioPrestamo
          key={newPrestamo.negocio_estado}
          estado={newPrestamo.negocio_estado}
          valor={newPrestamo.negocio_municipio}
          etiqueta="Alcaldía o Municipio"
          onChange={(valor) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_municipio: valor,
            }))
          }
        />

        <input
          type="text"
          inputMode="numeric"
          placeholder="Código Postal"
          value={newPrestamo.negocio_cp}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_cp:
                e.target.value.replace(/\D/g, '').slice(0, 5),
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />

        <input
          type="text"
          placeholder="Entre Calles"
          value={newPrestamo.negocio_entre_calles}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_entre_calles: e.target.value,
            }))
          }
          className="md:col-span-2 px-3 py-2 border rounded-lg"
        />

        <textarea
          rows="2"
          placeholder="Referencias del domicilio"
          value={newPrestamo.negocio_referencias}
          onChange={(e) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_referencias: e.target.value,
            }))
          }
          className="md:col-span-2 px-3 py-2 border rounded-lg"
        />

      </div>
    </div>


    {/* FORMAL */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Su negocio es formal?
      </label>

      <select
        value={newPrestamo.negocio_formal}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            negocio_formal: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>


    {/* EMPLEADOS */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Cuántos empleados tiene?
      </label>

      <select
        value={newPrestamo.negocio_num_empleados}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            negocio_num_empleados: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      >
        <option value="">Seleccione</option>
        <option value="0">0</option>
        <option value="1_A_2">1 a 2</option>
        <option value="MAS_DE_2">Más de 2</option>
        <option value="MAS_DE_10">Más de 10</option>
        <option value="MAS_DE_50">Más de 50</option>
      </select>
    </div>


    {/* GASTOS */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Cuáles son sus gastos mensuales del negocio?
      </label>

      <input
        type="text"
        value={newPrestamo.negocio_gastos_mensuales}
        onChange={(e) =>
          setNewPrestamo((p) => ({
            ...p,
            negocio_gastos_mensuales: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
        placeholder="Describa los gastos mensuales"
      />
    </div>


    {/* UTILIDAD */}
    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Cuál es su utilidad aproximada?
      </label>

      <div className="relative">
        <CampoMontoPrestamo
          valor={newPrestamo.negocio_utilidad_aproximada}
          onChange={(valor) =>
            setNewPrestamo((p) => ({
              ...p,
              negocio_utilidad_aproximada: valor,
            }))
          }
          className="w-full px-3 py-2 border rounded-lg"
          placeholder="$0.00"
        />
      </div>
    </div>

  </div>
)}

{/* ====================================================== */}
{/* ============== EVALUACIÓN CREDITICIA ================= */}
{/* ====================================================== */}

<div className="border-t-2 border-indigo-500 pt-5 mt-5">
  <h4 className="text-lg font-bold text-slate-900 mb-1">
    Evaluación Crediticia
  </h4>

  <p className="text-sm text-slate-500">
    Capacidad de pago, destino del crédito y contingencias.
  </p>
</div>


{/* CAPACIDAD MÁXIMA */}
<div>
  <label className="block text-sm font-semibold text-slate-700 mb-2">
    ¿Cuál es el pago máximo que podría hacer sin atrasarse?
  </label>

  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">

    <select
      value={evaluacionCrediticia.capacidad_pago_periodicidad}
      onChange={(e) =>
        setEvaluacionCrediticia((p) => ({
          ...p,
          capacidad_pago_periodicidad: e.target.value,
        }))
      }
      className="w-full px-3 py-2 border rounded-lg"
    >
      <option value="">Periodicidad</option>
      <option value="SEMANAL">Semanal</option>
      <option value="QUINCENAL">Quincenal</option>
      <option value="MENSUAL">Mensual</option>
    </select>

    <div className="relative">
      <CampoMontoPrestamo
        valor={evaluacionCrediticia.capacidad_pago_monto}
        onChange={(valor) =>
          setEvaluacionCrediticia((p) => ({
            ...p,
            capacidad_pago_monto: valor,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
        placeholder="Monto máximo"
      />
    </div>

  </div>
</div>


{/* DESTINO DEL DINERO */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    ¿Para qué necesita el dinero?
  </label>

  <textarea
    rows="2"
    value={evaluacionCrediticia.destino_dinero}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        destino_dinero: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  />
</div>


{/* GENERARÁ INGRESOS */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    ¿Ese uso generará ingresos?
  </label>

  <select
    value={evaluacionCrediticia.uso_generara_ingresos}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        uso_generara_ingresos: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  >
    <option value="">Seleccione</option>
    <option value="SI">Sí</option>
    <option value="NO">No</option>
  </select>
</div>


{evaluacionCrediticia.uso_generara_ingresos === 'SI' && (
  <div>
    <label className="block text-sm text-slate-700 mb-1">
      ¿En cuánto tiempo recuperará la inversión?
    </label>

    <input
      type="text"
      value={evaluacionCrediticia.tiempo_recuperacion}
      onChange={(e) =>
        setEvaluacionCrediticia((p) => ({
          ...p,
          tiempo_recuperacion: e.target.value,
        }))
      }
      className="w-full px-3 py-2 border rounded-lg"
      placeholder="Ej. 6 meses, 1 año..."
    />
  </div>
)}


{/* RIESGO */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    ¿Qué pasaría si el negocio, plan o proyecto no funciona?
  </label>

  <textarea
    rows="3"
    value={evaluacionCrediticia.riesgo_si_no_funciona}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        riesgo_si_no_funciona: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  />
</div>


{/* OTROS INGRESOS */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    Otros ingresos
  </label>

  <textarea
    rows="2"
    value={evaluacionCrediticia.otros_ingresos}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        otros_ingresos: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
    placeholder="Indique otros ingresos, si existen"
  />
</div>


{/* NO PUEDE PAGAR */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    ¿Qué haría si no puede pagar una mensualidad?
  </label>

  <textarea
    rows="2"
    value={evaluacionCrediticia.accion_si_no_puede_pagar}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        accion_si_no_puede_pagar: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  />
</div>


{/* SIN INGRESOS UN MES */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    ¿Qué pasaría si deja de recibir dinero un mes?
  </label>

  <textarea
    rows="2"
    value={evaluacionCrediticia.accion_si_sin_ingresos_mes}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        accion_si_sin_ingresos_mes: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  />
</div>


{/* EMERGENCIA */}
<div>
  <label className="block text-sm text-slate-700 mb-1">
    Si hoy tuviera una emergencia fuerte, ¿cómo la resolvería?
  </label>

  <textarea
    rows="2"
    value={evaluacionCrediticia.accion_emergencia_fuerte}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        accion_emergencia_fuerte: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg"
  />
</div>


{/* PREGUNTA PRINCIPAL */}
<div className="border-2 border-amber-400 bg-amber-50 rounded-xl p-4">
  <p className="text-xs font-bold text-amber-700 uppercase mb-1">
    Pregunta más importante de la entrevista
  </p>

  <label className="block text-sm font-bold text-slate-900 mb-2">
    Explíqueme exactamente de dónde saldrá el dinero para pagar este préstamo
  </label>

  <textarea
    rows="4"
    value={evaluacionCrediticia.fuente_pago_prestamo}
    onChange={(e) =>
      setEvaluacionCrediticia((p) => ({
        ...p,
        fuente_pago_prestamo: e.target.value,
      }))
    }
    className="w-full px-3 py-2 border rounded-lg bg-white"
  />
</div>


{/* ====================================================== */}
{/* ======================= AVAL ========================== */}
{/* ====================================================== */}

<div className="border-t-2 border-indigo-500 pt-5 mt-5">

  <label className="block text-sm font-bold text-slate-900 mb-2">
    ¿Cuenta con Aval?
  </label>

  <div className="flex gap-6">

    <label className="flex items-center gap-2">
      <input
        type="radio"
        name="cuenta_con_aval"
        checked={evaluacionCrediticia.cuenta_con_aval === true}
        onChange={() =>
          setEvaluacionCrediticia((p) => ({
            ...p,
            cuenta_con_aval: true,
          }))
        }
      />
      Sí
    </label>

    <label className="flex items-center gap-2">
      <input
        type="radio"
        name="cuenta_con_aval"
        checked={evaluacionCrediticia.cuenta_con_aval === false}
        onChange={() =>
          setEvaluacionCrediticia((p) => ({
            ...p,
            cuenta_con_aval: false,
          }))
        }
      />
      No
    </label>

  </div>
</div>


{evaluacionCrediticia.cuenta_con_aval && (
  <div className="space-y-4 border border-slate-200 rounded-xl p-4 bg-slate-50">

    <h4 className="font-bold text-slate-900">
      Datos del Aval
    </h4>


    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

      <input
        type="text"
        placeholder="Nombre completo"
        value={avalPrestamo.nombre}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            nombre: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="number"
        min="18"
        max="120"
        placeholder="Edad"
        value={avalPrestamo.edad}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            edad: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="tel"
        inputMode="numeric"
        placeholder="Celular"
        value={avalPrestamo.celular}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            celular: e.target.value
              .replace(/\D/g, '')
              .slice(0, 15),
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="text"
        placeholder="¿A qué se dedica?"
        value={avalPrestamo.ocupacion}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            ocupacion: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

    </div>
    {/* ================= IDENTIFICACIÓN DEL AVAL ================= */}
    <div
  className={`border rounded-xl p-4 ${
    erroresFormulario.identificacionAval
      ? 'border-red-500 bg-red-50'
      : 'border-slate-200 bg-white'
  }`}
>

      <label className="block text-sm font-semibold text-slate-800 mb-2">
        Copia de identificación del Aval *
      </label>

      <p className="text-xs text-slate-500 mb-3">
        Adjunte INE, pasaporte u otra identificación oficial.
        PDF, JPG o PNG. Máximo 10 MB.
      </p>

  {!archivoIdentificacionAval && (
  <EstadoDocumentoHeredado
    anterior={documentosAnteriores.aval}
    ruta={documentosReutilizables.aval}
    cargando={abriendoDocumento === documentosReutilizables.aval}
    onVer={() => handleVerDocumentoPrestamo(documentosReutilizables.aval)}
    onOtro={() => setReemplazosDocumentos((prev) => ({ ...prev, aval: true }))}
    textoOtro="Es otro aval"
  />
)}

{erroresFormulario.identificacionAval && (
  <p className="mb-3 text-sm font-semibold text-red-600">
    ⚠ {erroresFormulario.identificacionAval}
  </p>
)}

      <label
        className="
          flex
          items-center
          justify-center
          gap-2
          w-full
          sm:w-auto
          sm:inline-flex
          px-4
          py-3
          sm:py-2
          bg-indigo-600
          text-white
          rounded-xl
          cursor-pointer
          hover:bg-indigo-700
          transition-colors
          font-medium
          text-sm
        "
      >
        <span>📎</span>

        <span>
          {(archivoIdentificacionAval || documentosReutilizables.aval)
            ? 'Cambiar archivo'
            : 'Adjuntar identificación'}
        </span>

        <input
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          onChange={(e) => {
  const file = e.target.files?.[0] || null;

  const errorArchivo = validarArchivoPrestamo(file);

  if (errorArchivo) {
    setArchivoIdentificacionAval(null);

    setErroresFormulario((prev) => ({
      ...prev,
      identificacionAval: errorArchivo,
    }));

    e.target.value = '';
    return;
  }

  setArchivoIdentificacionAval(file);

  setErroresFormulario((prev) => ({
    ...prev,
    identificacionAval: '',
  }));
}}
          className="hidden"
        />
      </label>

      {archivoIdentificacionAval && (
        <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">

          <div className="flex items-start justify-between gap-3">

            <div className="min-w-0">
              <p className="text-sm font-medium text-emerald-800">
                Archivo seleccionado
              </p>

              <p className="text-xs text-emerald-700 break-all mt-1">
                {archivoIdentificacionAval.name}
              </p>

              <p className="text-xs text-slate-500 mt-1">
                {(archivoIdentificacionAval.size / 1024 / 1024).toFixed(2)} MB
              </p>
            </div>

            <button
              type="button"
              onClick={() => setArchivoIdentificacionAval(null)}
              className="shrink-0 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
            >
              Quitar
            </button>

          </div>

        </div>
      )}

    </div>

    <h5 className="font-semibold text-slate-800">
      Domicilio del Aval
    </h5>

    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

      <input
        type="text"
        placeholder="Calle"
        value={avalPrestamo.domicilio_calle}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_calle: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="text"
        placeholder="Número"
        value={avalPrestamo.domicilio_numero}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_numero: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="text"
        placeholder="Edificio (opcional)"
        value={avalPrestamo.domicilio_edificio}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_edificio: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="text"
        placeholder="Colonia"
        value={avalPrestamo.domicilio_colonia}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_colonia: e.target.value,
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />


      <select
        value={avalPrestamo.domicilio_estado}
        onChange={(e) => {
          const estado = e.target.value;

          setAvalPrestamo((p) => ({
            ...p,
            domicilio_estado: estado,
            domicilio_municipio: estado === p.domicilio_estado ? p.domicilio_municipio : '',
            domicilio_pais:
              estado === 'EXTRANJERO'
                ? p.domicilio_pais
                : '',
          }));
        }}
        className="px-3 py-2 border rounded-lg"
      >
        <option value="">Estado</option>

        {ESTADOS_MEXICO.map((estado) => (
          <option key={estado} value={estado}>
            {estado}
          </option>
        ))}

        <option value="EXTRANJERO">
          Extranjero
        </option>
      </select>


      {avalPrestamo.domicilio_estado === 'EXTRANJERO' && (
        <input
          type="text"
          placeholder="País"
          value={avalPrestamo.domicilio_pais}
          onChange={(e) =>
            setAvalPrestamo((p) => ({
              ...p,
              domicilio_pais: e.target.value,
            }))
          }
          className="px-3 py-2 border rounded-lg"
        />
      )}


      <SelectorMunicipioPrestamo
        key={avalPrestamo.domicilio_estado}
        estado={avalPrestamo.domicilio_estado}
        valor={avalPrestamo.domicilio_municipio}
        etiqueta="Alcaldía o Municipio"
        onChange={(valor) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_municipio: valor,
          }))
        }
      />

      <input
        type="text"
        inputMode="numeric"
        placeholder="Código Postal"
        value={avalPrestamo.domicilio_cp}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_cp: e.target.value
              .replace(/\D/g, '')
              .slice(0, 5),
          }))
        }
        className="px-3 py-2 border rounded-lg"
      />

      <input
        type="text"
        placeholder="Entre Calles"
        value={avalPrestamo.domicilio_entre_calles}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_entre_calles: e.target.value,
          }))
        }
        className="md:col-span-2 px-3 py-2 border rounded-lg"
      />

      <textarea
        rows="2"
        placeholder="Referencias del domicilio"
        value={avalPrestamo.domicilio_referencias}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            domicilio_referencias: e.target.value,
          }))
        }
        className="md:col-span-2 px-3 py-2 border rounded-lg"
      />

    </div>


    <div>
      <label className="block text-sm text-slate-700 mb-1">
        ¿Tiene redes sociales?
      </label>

      <select
        value={avalPrestamo.tiene_redes_sociales}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            tiene_redes_sociales: e.target.value,
            redes_sociales_detalle:
              e.target.value === 'SI'
                ? p.redes_sociales_detalle
                : '',
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>


    {avalPrestamo.tiene_redes_sociales === 'SI' && (
      <input
        type="text"
        placeholder="Red social / usuario / enlace"
        value={avalPrestamo.redes_sociales_detalle}
        onChange={(e) =>
          setAvalPrestamo((p) => ({
            ...p,
            redes_sociales_detalle: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg"
      />
    )}

  </div>
)}

{/* ===================================================== */}
{/* ===================== GARANTÍAS ====================== */}
{/* ===================================================== */}

<div className="border-t-2 border-indigo-500 pt-5 mt-5 space-y-5">

  <div>
    <h4 className="text-lg font-bold text-slate-900">
      Garantías
    </h4>
    <p className="text-sm text-slate-500">
      Información sobre activos que pueden respaldar el préstamo.
    </p>
  </div>

  {/* ================= PROPIEDAD ================= */}

  <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50">

    <div>
      <label className="block text-sm font-semibold text-slate-800 mb-2">
        ¿Tiene propiedades?
      </label>

      <select
        value={evaluacionCrediticia.tiene_propiedades}
        onChange={(e) =>
          setEvaluacionCrediticia((p) => ({
            ...p,
            tiene_propiedades: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg bg-white"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>

    {evaluacionCrediticia.tiene_propiedades === 'SI' && (
      <div className="space-y-4">

        <h5 className="font-bold text-slate-900">
          Datos de la propiedad
        </h5>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            ¿A quién pertenece la propiedad?
          </label>

          <select
            value={garantiasPrestamo.propiedad_pertenece_a}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                propiedad_pertenece_a: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg bg-white"
          >
            <option value="SOLICITANTE">Solicitante</option>
            <option value="AVAL">Aval</option>
          </select>
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Tipo de propiedad
          </label>

          <select
            value={garantiasPrestamo.propiedad_tipo}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                propiedad_tipo: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg bg-white"
          >
            <option value="">Seleccione</option>
            <option value="CASA">Casa</option>
            <option value="DEPARTAMENTO">Departamento</option>
            <option value="TERRENO">Terreno</option>
            <option value="LOCAL">Local comercial</option>
            <option value="BODEGA">Bodega</option>
            <option value="OTRO">Otro</option>
          </select>
        </div>

        <div>
          <h6 className="font-semibold text-slate-800 mb-2">
            Dirección de la propiedad
          </h6>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

            <input
              type="text"
              placeholder="Calle"
              value={garantiasPrestamo.propiedad_calle}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_calle: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <input
              type="text"
              placeholder="Número"
              value={garantiasPrestamo.propiedad_numero}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_numero: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <input
              type="text"
              placeholder="Edificio"
              value={garantiasPrestamo.propiedad_edificio}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_edificio: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <input
              type="text"
              placeholder="Colonia"
              value={garantiasPrestamo.propiedad_colonia}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_colonia: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <select
              value={garantiasPrestamo.propiedad_estado}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_estado: e.target.value,
                  propiedad_municipio: e.target.value === p.propiedad_estado ? p.propiedad_municipio : '',
                  propiedad_pais:
                    e.target.value === 'EXTRANJERO'
                      ? p.propiedad_pais
                      : '',
                }))
              }
              className="px-3 py-2 border rounded-lg bg-white"
            >
              <option value="">Estado</option>

              {ESTADOS_MEXICO.map((estado) => (
                <option key={estado} value={estado}>
                  {estado}
                </option>
              ))}

              <option value="EXTRANJERO">Extranjero</option>
            </select>

            {garantiasPrestamo.propiedad_estado === 'EXTRANJERO' && (
              <input
                type="text"
                placeholder="País"
                value={garantiasPrestamo.propiedad_pais}
                onChange={(e) =>
                  setGarantiasPrestamo((p) => ({
                    ...p,
                    propiedad_pais: e.target.value,
                  }))
                }
                className="px-3 py-2 border rounded-lg"
              />
            )}

            <SelectorMunicipioPrestamo
              key={garantiasPrestamo.propiedad_estado}
              estado={garantiasPrestamo.propiedad_estado}
              valor={garantiasPrestamo.propiedad_municipio}
              etiqueta="Alcaldía / Municipio"
              onChange={(valor) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_municipio: valor,
                }))
              }
            />

            <input
              type="text"
              inputMode="numeric"
              placeholder="Código Postal"
              value={garantiasPrestamo.propiedad_cp}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_cp: e.target.value
                    .replace(/\D/g, '')
                    .slice(0, 5),
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <input
              type="text"
              placeholder="Entre calles"
              value={garantiasPrestamo.propiedad_entre_calles}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_entre_calles: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

            <input
              type="text"
              placeholder="Referencias"
              value={garantiasPrestamo.propiedad_referencias}
              onChange={(e) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_referencias: e.target.value,
                }))
              }
              className="px-3 py-2 border rounded-lg"
            />

          </div>
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Valor estimado de la propiedad
          </label>

          <div className="relative">
            <CampoMontoPrestamo
              placeholder="$0.00"
              valor={garantiasPrestamo.propiedad_valor_estimado}
              onChange={(valor) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  propiedad_valor_estimado: valor,
                }))
              }
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Escritura o título de propiedad
          </label>

          <textarea
            rows="2"
            placeholder="Indique la documentación que acredita la propiedad"
            value={garantiasPrestamo.propiedad_documentacion}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                propiedad_documentacion: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>
        {/* ================= DOCUMENTO DE LA PROPIEDAD ================= */}
       <div
  className={`border rounded-xl p-4 ${
    erroresFormulario.documentoPropiedad
      ? 'border-red-500 bg-red-50'
      : 'border-slate-200 bg-white'
  }`}
>
          <label className="block text-sm font-semibold text-slate-800 mb-2">
            Documento que acredita la propiedad *
          </label>

         <p className="text-xs text-slate-500 mb-3">
  Adjunte escritura, título de propiedad u otro documento
  que acredite legalmente la propiedad.
  PDF, JPG o PNG. Máximo 10 MB.
</p>

{!archivoDocumentoPropiedad && (
  <EstadoDocumentoHeredado
    anterior={documentosAnteriores.propiedad}
    ruta={documentosReutilizables.propiedad}
    cargando={abriendoDocumento === documentosReutilizables.propiedad}
    onVer={() => handleVerDocumentoPrestamo(documentosReutilizables.propiedad)}
    onOtro={() => setReemplazosDocumentos((prev) => ({ ...prev, propiedad: true }))}
    textoOtro="Es otra propiedad"
  />
)}

{erroresFormulario.documentoPropiedad && (
  <p className="mb-3 text-sm font-semibold text-red-600">
    ⚠ {erroresFormulario.documentoPropiedad}
  </p>
)}

          <label
            className="
              flex
              items-center
              justify-center
              gap-2
              w-full
              sm:w-auto
              sm:inline-flex
              px-4
              py-3
              sm:py-2
              bg-indigo-600
              text-white
              rounded-xl
              cursor-pointer
              hover:bg-indigo-700
              transition-colors
              font-medium
              text-sm
            "
          >
            <span>📎</span>

            <span>
              {(archivoDocumentoPropiedad || documentosReutilizables.propiedad)
                ? 'Cambiar documento'
                : 'Adjuntar documento'}
            </span>

            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
             onChange={(e) => {
  const file = e.target.files?.[0] || null;

  const errorArchivo = validarArchivoPrestamo(file);

  if (errorArchivo) {
    setArchivoDocumentoPropiedad(null);

    setErroresFormulario((prev) => ({
      ...prev,
      documentoPropiedad: errorArchivo,
    }));

    e.target.value = '';
    return;
  }

  setArchivoDocumentoPropiedad(file);

  setErroresFormulario((prev) => ({
    ...prev,
    documentoPropiedad: '',
  }));
}}
              className="hidden"
            />
          </label>

          {archivoDocumentoPropiedad && (
            <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">

              <div className="flex items-start justify-between gap-3">

                <div className="min-w-0">
                  <p className="text-sm font-medium text-emerald-800">
                    Documento seleccionado
                  </p>

                  <p className="text-xs text-emerald-700 break-all mt-1">
                    {archivoDocumentoPropiedad.name}
                  </p>

                  <p className="text-xs text-slate-500 mt-1">
                    {(archivoDocumentoPropiedad.size / 1024 / 1024).toFixed(2)} MB
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setArchivoDocumentoPropiedad(null)}
                  className="shrink-0 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
                >
                  Quitar
                </button>

              </div>

            </div>
          )}

        </div>
        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Hipotecas o gravámenes existentes
          </label>

          <textarea
            rows="2"
            placeholder="Indique montos y entidades si aplica"
            value={garantiasPrestamo.propiedad_gravamenes}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                propiedad_gravamenes: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

      </div>
    )}

  </div>


  {/* ================= VEHÍCULO ================= */}

  <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50">

    <div>
      <label className="block text-sm font-semibold text-slate-800 mb-2">
        ¿Tiene automóvil?
      </label>

      <select
        value={evaluacionCrediticia.tiene_automovil}
        onChange={(e) =>
          setEvaluacionCrediticia((p) => ({
            ...p,
            tiene_automovil: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg bg-white"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>

    {evaluacionCrediticia.tiene_automovil === 'SI' && (
      <div className="space-y-4">

        <h5 className="font-bold text-slate-900">
          Datos del vehículo
        </h5>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            ¿A quién pertenece el vehículo?
          </label>

          <select
            value={garantiasPrestamo.vehiculo_pertenece_a}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_pertenece_a: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg bg-white"
          >
            <option value="SOLICITANTE">Solicitante</option>
            <option value="AVAL">Aval</option>
          </select>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">

          <input
            type="text"
            placeholder="Marca"
            value={garantiasPrestamo.vehiculo_marca}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_marca: e.target.value,
              }))
            }
            className="px-3 py-2 border rounded-lg"
          />

          <input
            type="text"
            placeholder="Modelo"
            value={garantiasPrestamo.vehiculo_modelo}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_modelo: e.target.value,
              }))
            }
            className="px-3 py-2 border rounded-lg"
          />

          <input
            type="number"
            min="1900"
            max="2100"
            placeholder="Año de fabricación"
            value={garantiasPrestamo.vehiculo_anio}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_anio: e.target.value,
              }))
            }
            className="px-3 py-2 border rounded-lg"
          />

          <div className="relative">
            <CampoMontoPrestamo
              placeholder="Valor estimado"
              valor={garantiasPrestamo.vehiculo_valor_estimado}
              onChange={(valor) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  vehiculo_valor_estimado: valor,
                }))
              }
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>

        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Documentación de propiedad
          </label>

          <textarea
            rows="2"
            placeholder="Título, factura, tarjeta de circulación, etc."
            value={garantiasPrestamo.vehiculo_documentacion}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_documentacion: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

{/* ================= DOCUMENTO DEL VEHÍCULO ================= */}
<div
  className={`border rounded-xl p-4 ${
    erroresFormulario.documentoVehiculo
      ? 'border-red-500 bg-red-50'
      : 'border-slate-200 bg-white'
  }`}
>

  <label className="block text-sm font-semibold text-slate-800 mb-2">
    Documento que acredita la propiedad del vehículo *
  </label>

<p className="text-xs text-slate-500 mb-3">
  Adjunte factura, título del vehículo, carta factura u otro documento
  que acredite la propiedad. PDF, JPG o PNG. Máximo 10 MB.
</p>

{!archivoDocumentoVehiculo && (
  <EstadoDocumentoHeredado
    anterior={documentosAnteriores.vehiculo}
    ruta={documentosReutilizables.vehiculo}
    cargando={abriendoDocumento === documentosReutilizables.vehiculo}
    onVer={() => handleVerDocumentoPrestamo(documentosReutilizables.vehiculo)}
    onOtro={() => setReemplazosDocumentos((prev) => ({ ...prev, vehiculo: true }))}
    textoOtro="Es otro vehículo"
  />
)}

{erroresFormulario.documentoVehiculo && (
  <p className="mb-3 text-sm font-semibold text-red-600">
    ⚠ {erroresFormulario.documentoVehiculo}
  </p>
)}


  <label
    className="
      flex
      items-center
      justify-center
      gap-2
      w-full
      sm:w-auto
      sm:inline-flex
      px-4
      py-3
      sm:py-2
      bg-indigo-600
      text-white
      rounded-xl
      cursor-pointer
      hover:bg-indigo-700
      transition-colors
      font-medium
      text-sm
    "
  >
    <span>📎</span>

    <span>
      {(archivoDocumentoVehiculo || documentosReutilizables.vehiculo)
        ? 'Cambiar documento'
        : 'Adjuntar documento'}
    </span>

    <input
      type="file"
      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
     onChange={(e) => {
  const file = e.target.files?.[0] || null;

  const errorArchivo = validarArchivoPrestamo(file);

  if (errorArchivo) {
    setArchivoDocumentoVehiculo(null);

    setErroresFormulario((prev) => ({
      ...prev,
      documentoVehiculo: errorArchivo,
    }));

    e.target.value = '';
    return;
  }

  setArchivoDocumentoVehiculo(file);

  setErroresFormulario((prev) => ({
    ...prev,
    documentoVehiculo: '',
  }));
}}
      className="hidden"
    />
  </label>

  {archivoDocumentoVehiculo && (
    <div className="mt-3 p-3 bg-emerald-50 border border-emerald-200 rounded-lg">

      <div className="flex items-start justify-between gap-3">

        <div className="min-w-0">
          <p className="text-sm font-medium text-emerald-800">
            Documento seleccionado
          </p>

          <p className="text-xs text-emerald-700 break-all mt-1">
            {archivoDocumentoVehiculo.name}
          </p>

          <p className="text-xs text-slate-500 mt-1">
            {(archivoDocumentoVehiculo.size / 1024 / 1024).toFixed(2)} MB
          </p>
        </div>

        <button
          type="button"
          onClick={() =>
            setArchivoDocumentoVehiculo(null)
          }
          className="shrink-0 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100"
        >
          Quitar
        </button>

      </div>

    </div>
  )}

</div>
              
        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Gravámenes o préstamos pendientes
          </label>

          <textarea
            rows="2"
            placeholder="Indique si existe algún financiamiento o gravamen"
            value={garantiasPrestamo.vehiculo_gravamenes}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                vehiculo_gravamenes: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

      </div>
    )}

  </div>


  {/* ================= OTROS ACTIVOS ================= */}

  <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50">

    <div>
      <label className="block text-sm font-semibold text-slate-800 mb-2">
        ¿Cuenta con otro activo que pueda dejar como garantía?
      </label>

      <select
        value={garantiasPrestamo.tiene_otro_activo}
        onChange={(e) =>
          setGarantiasPrestamo((p) => ({
            ...p,
            tiene_otro_activo: e.target.value,
          }))
        }
        className="w-full px-3 py-2 border rounded-lg bg-white"
      >
        <option value="">Seleccione</option>
        <option value="SI">Sí</option>
        <option value="NO">No</option>
      </select>
    </div>

    {garantiasPrestamo.tiene_otro_activo === 'SI' && (
      <div className="space-y-4">

        <h5 className="font-bold text-slate-900">
          Otro activo
        </h5>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            ¿A quién pertenece?
          </label>

          <select
            value={garantiasPrestamo.otro_pertenece_a}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                otro_pertenece_a: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg bg-white"
          >
            <option value="SOLICITANTE">Solicitante</option>
            <option value="AVAL">Aval</option>
          </select>
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Tipo de activo
          </label>

          <input
            type="text"
            placeholder="Ej. joyas, maquinaria, equipo, objetos de valor..."
            value={garantiasPrestamo.otro_tipo}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                otro_tipo: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Descripción del activo
          </label>

          <textarea
            rows="3"
            placeholder="Describa detalladamente el activo"
            value={garantiasPrestamo.otro_descripcion}
            onChange={(e) =>
              setGarantiasPrestamo((p) => ({
                ...p,
                otro_descripcion: e.target.value,
              }))
            }
            className="w-full px-3 py-2 border rounded-lg"
          />
        </div>

        <div>
          <label className="block text-sm text-slate-700 mb-1">
            Valor estimado
          </label>

          <div className="relative">
            <CampoMontoPrestamo
              placeholder="$0.00"
              valor={garantiasPrestamo.otro_valor_estimado}
              onChange={(valor) =>
                setGarantiasPrestamo((p) => ({
                  ...p,
                  otro_valor_estimado: valor,
                }))
              }
              className="w-full px-3 py-2 border rounded-lg"
            />
          </div>
        </div>

      </div>
    )}

  </div>

</div>

              {/* Monto / Plazos */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-700 mb-1">Monto solicitado</label>
                  <CampoMontoPrestamo
                    className="w-full px-3 py-2 border rounded-lg"
                    valor={newPrestamo.monto_solicitado}
                    onChange={(valor) => setNewPrestamo((p) => ({ ...p, monto_solicitado: valor }))}
                  />
                </div>
                <div>
                  <label className="block text-sm text-slate-700 mb-1">Número de plazos</label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    className="w-full px-3 py-2 border rounded-lg"
                    value={newPrestamo.numero_plazos}
                    onChange={(e) => setNewPrestamo((p) => ({ ...p, numero_plazos: e.target.value }))}
                  />
                </div>
              </div>

{/* Tipo de plazo / Interés */}
<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
  <div>
    <label className="block text-sm text-slate-700 mb-1">
      Tipo de plazo
    </label>

    <select
      className="w-full px-3 py-2 border rounded-lg"
      value={newPrestamo.tipo_plazo}
      onChange={(e) =>
        setNewPrestamo((p) => ({
          ...p,
          tipo_plazo: e.target.value
        }))
      }
    >
      <option value="mensual">Mensual</option>
      <option value="quincenal">Quincenal</option>
      <option value="semanal">Semanal</option>
    </select>
  </div>

  <div>
    <label className="block text-sm text-slate-700 mb-1">
      Interés por periodo (%)
    </label>

    {/* Escritorio */}
    <CampoTasaPrestamo
      className="hidden md:block w-full px-3 py-2 border rounded-lg"
      valor={newPrestamo.interes}
      onChange={(valor) => setNewPrestamo((p) => ({ ...p, interes: valor }))}
    />

    {/* Móvil */}
    <div className="flex md:hidden items-stretch gap-2">
      <button
        type="button"
        className="w-11 shrink-0 rounded-lg border border-slate-200 bg-slate-100 text-lg font-semibold text-slate-700 active:bg-slate-200"
        onClick={() =>
          setNewPrestamo((p) => ({
            ...p,
            interes: ajustarTasa(p.interes, -50)
          }))
        }
      >
        −
      </button>

      <CampoTasaPrestamo
        className="min-w-0 flex-1 px-3 py-2 border rounded-lg text-center"
        valor={newPrestamo.interes}
        onChange={(valor) => setNewPrestamo((p) => ({ ...p, interes: valor }))}
      />

      <button
        type="button"
        className="w-11 shrink-0 rounded-lg border border-slate-200 bg-slate-100 text-lg font-semibold text-slate-700 active:bg-slate-200"
        onClick={() =>
          setNewPrestamo((p) => ({
            ...p,
            interes: ajustarTasa(p.interes, 50)
          }))
        }
      >
        +
      </button>
    </div>
  </div>
</div>

              {/* Fecha de solicitud + Resumen */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm text-slate-700 mb-1">Fecha de solicitud</label>
                 <input
  type="date"
  className="w-full px-3 py-2 border rounded-lg"
  value={
    /^\d{4}-\d{2}-\d{2}$/.test(newPrestamo.fecha_solicitud)
      ? newPrestamo.fecha_solicitud
      : ''
  }
  onFocus={(e) => {
    if (e.target.showPicker) e.target.showPicker();
  }}
  onClick={(e) => {
    if (e.target.showPicker) e.target.showPicker();
  }}
  onChange={(e) =>
    setNewPrestamo((p) => ({
      ...p,
      fecha_solicitud: e.target.value
    }))
  }
/>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                  <div className="text-sm text-slate-700">
                    <div><span className="font-medium">Pago por periodo:</span> {formatCurrency(pagoPeriodo)}</div>
                    <div><span className="font-medium">Interés (1er periodo aprox.):</span> {formatCurrency(interesPeriodoEstimado)}</div>
                    <div><span className="font-medium">Abono a capital (1er periodo aprox.):</span> {formatCurrency(abonoCapitalPeriodo)}</div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  className="px-4 py-2 rounded-lg bg-slate-100"
                  onClick={() => { setShowAddPrestamoModal(false); resetNuevoPrestamo(); }}
                  disabled={submitting}
                >
                  Cancelar
                </button>
                <button
                  className="px-4 py-2 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60"
                  onClick={() => handleCreatePrestamo(false)}
                  disabled={submitting || cargandoDatosPrevios}
                >
                  {submitting ? 'Guardando…' : 'Guardar'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

{/* ====================================================== */}
{/* =========== CONFIRMAR NUEVO PRÉSTAMO ================= */}
{/* ====================================================== */}

{showConfirmPrestamoModal && (
  <div className="fixed inset-0 bg-black/60 z-[9999] flex items-center justify-center p-4">

    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">

      <div className="p-6 text-center">

        <div className="w-16 h-16 mx-auto rounded-full bg-amber-100 flex items-center justify-center mb-4">
          <span className="text-3xl">
            ⚠️
          </span>
        </div>

        <h3 className="text-xl font-bold text-slate-900">
          Confirmar registro
        </h3>

        <p className="text-slate-600 mt-3">
          ¿Está seguro de guardar la información capturada?
        </p>

        <p className="text-sm text-slate-500 mt-2">
          Revise que la entrevista, aval, garantías,
          monto, plazos, interés y fecha sean correctos.
        </p>

        <dl className="mt-4 text-left rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 text-sm">
          <div className="flex justify-between gap-2"><dt>Monto solicitado</dt><dd className="font-semibold">{formatCurrency(newPrestamo.monto_solicitado)}</dd></div>
          <div className="flex justify-between gap-2"><dt>Plazos</dt><dd className="font-semibold">{newPrestamo.numero_plazos} · {newPrestamo.tipo_plazo}</dd></div>
          <div className="flex justify-between gap-2 items-center border-t border-slate-200 pt-2"><dt>Tasa de interés por periodo</dt><dd className="font-bold text-lg text-emerald-700 tabular-nums">{tasaTexto(tasaConfirmada)}%</dd></div>
        </dl>
        <button
          type="button"
          onClick={previsualizarCorridaAlta}
          disabled={previsualizandoCorrida || submitting || cargandoDatosPrevios}
          className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-600 text-emerald-800 px-4 py-3 font-semibold hover:bg-emerald-50 disabled:opacity-50"
        >
          {previsualizandoCorrida ? 'Generando corrida…' : 'Ver corrida antes de aprobar (PDF)'}
        </button>
        {errorVistaCorrida && <p role="alert" className="mt-2 text-left text-sm text-red-700">{errorVistaCorrida}</p>}

      </div>


      <div className="border-t border-slate-200 p-4 flex flex-col sm:flex-row gap-3">

        <button
          type="button"
          onClick={() => {
            setShowConfirmPrestamoModal(false);
            setTasaConfirmada(null);
            terminosConfirmadosRef.current = null;
            setErrorVistaCorrida('');
          }}
          disabled={submitting || previsualizandoCorrida}
          className="
            w-full
            px-4
            py-3
            bg-slate-100
            text-slate-700
            rounded-xl
            font-medium
            hover:bg-slate-200
          "
        >
          No, revisar información
        </button>


        <button
          type="button"
          onClick={() =>
            handleCreatePrestamo(true)
          }
          disabled={submitting || cargandoDatosPrevios || previsualizandoCorrida}
          className="
            w-full
            px-4
            py-3
            bg-emerald-600
            text-white
            rounded-xl
            font-semibold
            hover:bg-emerald-700
            disabled:opacity-50
          "
        >
          {submitting
            ? 'Guardando...'
            : 'Sí, guardar préstamo'}
        </button>

      </div>

    </div>

  </div>
)}

{/* ====================================================== */}
{/* ============ MODIFICAR CORRIDA PRÉSTAMO ============== */}
{/* ====================================================== */}

{showModificarCorridaModal && prestamoModificarTarget && (

  <div className="fixed inset-0 bg-black/60 z-[9999] flex items-center justify-center p-3 sm:p-4">

    <div className="bg-white w-full max-w-2xl max-h-[95vh] rounded-2xl shadow-2xl overflow-hidden flex flex-col">

      {/* ENCABEZADO */}
      <div className="p-5 border-b border-slate-200">

        <h3 className="text-xl font-bold text-slate-900">
          Modificar corrida del Préstamo No.{' '}
          {prestamoModificarTarget.numero_prestamo_socio}
        </h3>

        <p className="text-sm text-slate-500 mt-1">
          Esta operación requiere autorización de administrador.
        </p>

      </div>


      <div className="p-5 space-y-5 overflow-y-auto">

        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl">

          <p className="font-semibold text-amber-900">
            ⚠ Modificación de corrida
          </p>

          <p className="text-sm text-amber-800 mt-2">
            Al confirmar, la corrida actual será sustituida
            automáticamente por una nueva. Las fechas de pago
            no pueden modificarse manualmente.
          </p>

        </div>


        {/* FECHA ORIGINAL */}
        <div>

          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Fecha original de solicitud
          </label>

          <input
            type="text"
            readOnly
            value={formatFechaSolo(
              prestamoModificarTarget.fecha_solicitud
            )}
            className="
              w-full
              border
              border-slate-200
              bg-slate-100
              rounded-xl
              px-4
              py-3
              text-slate-600
              cursor-not-allowed
            "
          />

          <p className="text-xs text-slate-500 mt-1">
            Esta fecha no puede modificarse.
          </p>

        </div>


        {/* CAMPOS EDITABLES */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">

          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Monto solicitado *
            </label>

            <CampoMontoPrestamo
              valor={corridaEditada.monto_solicitado}
              onChange={(valor) =>
                setCorridaEditada((prev) => ({
                  ...prev,
                  monto_solicitado: valor,
                }))
              }
              className="w-full border border-slate-300 rounded-xl px-4 py-3"
            />

          </div>


          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Número de plazos *
            </label>

            <input
              type="number"
              min="1"
              step="1"
              value={corridaEditada.numero_plazos}
              onChange={(e) =>
                setCorridaEditada((prev) => ({
                  ...prev,
                  numero_plazos: e.target.value,
                }))
              }
              className="w-full border border-slate-300 rounded-xl px-4 py-3"
            />

          </div>


          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Tipo de plazo *
            </label>

            <select
              value={corridaEditada.tipo_plazo}
              onChange={(e) =>
                setCorridaEditada((prev) => ({
                  ...prev,
                  tipo_plazo: e.target.value,
                }))
              }
              className="w-full border border-slate-300 rounded-xl px-4 py-3"
            >
              <option value="semanal">Semanal</option>
              <option value="quincenal">Quincenal</option>
              <option value="mensual">Mensual</option>
            </select>

          </div>


          <div>

            <label className="block text-sm font-semibold text-slate-700 mb-1">
              Interés por periodo (%) *
            </label>

            <CampoTasaPrestamo
              valor={corridaEditada.interes}
              onChange={(valor) => setCorridaEditada((prev) => ({ ...prev, interes: valor }))}
              className="w-full border border-slate-300 rounded-xl px-4 py-3"
            />
            <p className="mt-2 text-sm text-slate-600">Tasa registrada: {tasaTexto(tasaPuntosBase(prestamoModificarTarget.interes))}% · Nueva tasa: <strong className="text-emerald-700">{tasaTexto(tasaPuntosBase(corridaEditada.interes))}%</strong></p>

          </div>

        </div>


        {/* ADMINISTRADOR */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">

          <p className="text-xs text-slate-500">
            Administrador que autoriza
          </p>

          <p className="font-semibold text-slate-900 break-all">
            {currentUserName}
          </p>

        </div>


        {/* PIN */}
        <div>

          <label className="block text-sm font-semibold text-slate-700 mb-1">
            PIN de administrador *
          </label>

          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
            value={pinModificarCorrida}
            onChange={(e) => {

              const valor =
                e.target.value.replace(/\D/g, '');

              setPinModificarCorrida(
                valor.slice(0, 6)
              );

              setErrorModificarCorrida('');

            }}
            placeholder="••••••"
            className="
              w-full
              border
              border-slate-300
              rounded-xl
              px-4
              py-3
              text-center
              text-xl
              tracking-[0.4em]
            "
          />

        </div>


        {/* MOTIVO */}
        <div>

          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Motivo de la modificación *
          </label>

          <textarea
            rows={3}
            value={motivoModificarCorrida}
            onChange={(e) => {

              setMotivoModificarCorrida(
                e.target.value
              );

              setErrorModificarCorrida('');

            }}
            placeholder="Ejemplo: Se corrigió el número de plazos acordado con el socio."
            className="w-full border border-slate-300 rounded-xl px-4 py-3 resize-none"
          />

        </div>


        {/* ERROR */}
        {errorModificarCorrida && (

          <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-red-700 text-sm font-medium">

            ⚠ {errorModificarCorrida}

          </div>

        )}


        {/* CONFIRMACIÓN */}
        <div className="p-4 bg-red-50 border border-red-200 rounded-xl">

          <p className="font-semibold text-red-800">
            ¿Está seguro de realizar esta modificación?
          </p>

          <p className="text-sm text-red-700 mt-1">
            La corrida anterior quedará conservada en la auditoría
            y será reemplazada por la nueva corrida.
          </p>

        </div>

      </div>


      {/* BOTONES */}
      <div className="p-4 border-t border-slate-200 flex flex-col sm:flex-row gap-3">

        <button
          type="button"
          disabled={modificandoCorrida}
          onClick={() => {

            setShowModificarCorridaModal(false);
            setPrestamoModificarTarget(null);
            setPinModificarCorrida('');
            setMotivoModificarCorrida('');
            setErrorModificarCorrida('');

          }}
          className="
            w-full
            px-4
            py-3
            bg-slate-100
            text-slate-700
            rounded-xl
            font-medium
            hover:bg-slate-200
            disabled:opacity-50
          "
        >
          No, regresar
        </button>


        <button
          type="button"
          disabled={modificandoCorrida}
          onClick={confirmarModificarCorrida}
          className="
            w-full
            px-4
            py-3
            bg-amber-500
            text-white
            rounded-xl
            font-semibold
            hover:bg-amber-600
            disabled:opacity-50
          "
        >
          {modificandoCorrida
            ? 'Modificando...'
            : 'Sí, modificar corrida'}
        </button>

      </div>

    </div>

  </div>

)}

{/* ====================================================== */}
{/* ============ CANCELACIÓN SEGURA PRÉSTAMO ============= */}
{/* ====================================================== */}

{showCancelarPrestamoModal && prestamoCancelarTarget && (

  <div className="fixed inset-0 bg-black/60 z-[9999] flex items-center justify-center p-4">

    <div className="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden">

      {/* ENCABEZADO */}
      <div className="p-5 border-b border-slate-200">

        <h3 className="text-xl font-bold text-slate-900">
          Cancelar Préstamo No.{' '}
          {prestamoCancelarTarget.numero_prestamo_socio}
        </h3>

        <p className="text-sm text-slate-500 mt-1">
          Esta operación requiere autorización de administrador.
        </p>

      </div>


      {/* CUERPO */}
      <div className="p-5 space-y-5">

        <div className="p-4 bg-red-50 border border-red-200 rounded-xl">

          <p className="font-semibold text-red-800">
            ¿Está seguro de cancelar este préstamo?
          </p>

          <p className="text-sm text-red-700 mt-2">
            El préstamo dejará de aparecer en la operación normal,
            pero su expediente no será eliminado y podrá restaurarse
            posteriormente desde Control de Préstamos.
          </p>

        </div>


        {/* DATOS DEL PRÉSTAMO */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">

            <div>
              <p className="text-slate-500">
                Préstamo
              </p>

              <p className="font-semibold text-slate-900">
                No. {prestamoCancelarTarget.numero_prestamo_socio}
              </p>
            </div>

            <div>
              <p className="text-slate-500">
                Monto
              </p>

              <p className="font-semibold text-slate-900">
                {formatCurrency(
                  prestamoCancelarTarget.monto_solicitado
                )}
              </p>
            </div>

            <div className="sm:col-span-2">
              <p className="text-slate-500">
                Administrador
              </p>

              <p className="font-semibold text-slate-900 break-all">
                {currentUserName}
              </p>
            </div>

          </div>

        </div>


        {/* PIN */}
        <div>

          <label className="block text-sm font-semibold text-slate-700 mb-1">
            PIN de administrador *
          </label>

          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            autoComplete="off"
            value={pinCancelarPrestamo}
            onChange={(e) => {

              const valor =
                e.target.value.replace(/\D/g, '');

              setPinCancelarPrestamo(
                valor.slice(0, 6)
              );

              setErrorCancelarPrestamo('');

            }}
            placeholder="••••••"
            className="
              w-full
              border
              border-slate-300
              rounded-xl
              px-4
              py-3
              text-center
              text-xl
              tracking-[0.4em]
              focus:outline-none
              focus:ring-2
              focus:ring-red-500
            "
          />

          <p className="text-xs text-slate-500 mt-1">
            Ingrese los 6 dígitos del PIN autorizado.
          </p>

        </div>


        {/* MOTIVO */}
        <div>

          <label className="block text-sm font-semibold text-slate-700 mb-1">
            Motivo de la cancelación *
          </label>

          <textarea
            value={motivoCancelarPrestamo}
            onChange={(e) => {

              setMotivoCancelarPrestamo(
                e.target.value
              );

              setErrorCancelarPrestamo('');

            }}
            rows={4}
            placeholder="Ejemplo: El socio decidió no aceptar las condiciones del préstamo."
            className="
              w-full
              border
              border-slate-300
              rounded-xl
              px-4
              py-3
              resize-none
              focus:outline-none
              focus:ring-2
              focus:ring-red-500
            "
          />

        </div>


        {/* ERROR */}
        {errorCancelarPrestamo && (

          <div className="p-3 bg-red-50 border border-red-300 rounded-xl text-red-700 text-sm font-medium">

            ⚠ {errorCancelarPrestamo}

          </div>

        )}

      </div>


      {/* BOTONES */}
      <div className="p-4 border-t border-slate-200 flex flex-col sm:flex-row gap-3">

        <button
          type="button"
          disabled={cancelandoPrestamo}
          onClick={() => {

            setShowCancelarPrestamoModal(false);
            setPrestamoCancelarTarget(null);
            setPinCancelarPrestamo('');
            setMotivoCancelarPrestamo('');
            setErrorCancelarPrestamo('');

          }}
          className="
            w-full
            px-4
            py-3
            bg-slate-100
            text-slate-700
            rounded-xl
            font-medium
            hover:bg-slate-200
            disabled:opacity-50
          "
        >
          No, regresar
        </button>


        <button
          type="button"
          disabled={cancelandoPrestamo}
          onClick={confirmarCancelarPrestamo}
          className="
            w-full
            px-4
            py-3
            bg-red-600
            text-white
            rounded-xl
            font-semibold
            hover:bg-red-700
            disabled:opacity-50
          "
        >
          {cancelandoPrestamo
            ? 'Cancelando...'
            : 'Sí, cancelar préstamo'}
        </button>

      </div>

    </div>

  </div>

)}

      {toastMessage && (
        <div className="fixed bottom-4 right-4 bg-green-500 text-white px-6 py-3 rounded-xl shadow-lg transition-opacity duration-300 z-50">
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default PrestamosModule;

