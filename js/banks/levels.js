// Output gain of each sound of the banks, measured with the app's own LUFS meter (see `balance` in soundlab.js).
export const BANK_LEVELS = {
  neAutopista: 2.29, neMetropoli: 0.963, neSierraNegra: 0.393, neMuroGaze: 1.2, neFestival: 2.59, neDescarga: 6.05, neCoroElectrico: 2.3, neNeonRoto: 1.08,
  neMaquinaDembow: 2.71, neMareaTrap: 1.85, neFaseLunar: 1.99, neArpegioCromo: 2.49, grCimiento: 2.45, grMediaNoche: 1.82, grPatinaje: 1.47, grCristalRoto: 1,
  grCaderas: 3.03, grCaidaLibre: 2.4, grLatido: 1.9, grOxido: 2.01, grHabla: 2.27, grPulgar: 1, grPedal: 1.45, grEmbestida: 1,
  prTerciopelo: 2.99, prHielo: 1.96, prMotor: 4.88, prColmillo: 0.901, prGota2: 5.55, prSantuario: 1.59, prCajaMusica: 2.13, prSirena: 2.04,
  prFlautaRota: 1.87, prMareaFM: 1.36, prMetralla: 9.31, prSaxo: 2.21, plMandibula: 0.452, plElastico: 3.37, plHorizonteRojo: 0.967, plVocoder: 3.73,
  plTelar: 3.47, plVidriera: 1.77, plCinta: 2, plAcordeClub: 6.94, plNebulosa: 1.88, plCoroGris: 1.78, plMotorJet: 2.75, plMetalUrbano: 1.72,
  maSelva: 3.98, maSecuencia: 3.21, maPulgares: 3.95, maCaribe: 2.99, maBarLento: 4.44, maEspectro: 2.59, maCopaAlta: 2.99, maTorre: 2.71,
  maFiesta: 2.94, maHielo: 2.43, maJuguete: 6.68, maImpacto: 2.07, vaMuralla: 1, vaPalma: 1, vaTormenta: 1, vaAmanecer: 1,
  vaBlusera: 1, vaHeroe: 1, vaTelefono: 1, vaDedosNoche: 1, vaOctavas: 1, vaAbismo: 1, vaDesierto: 1, vaAlReves: 1,
  cuPatio: 1.33, cuBosque: 0.57, cuDoce: 0.678, cuArpa: 0.651, cuKoto: 0.744, cuPizzicato: 0.564, cuLaud: 1.3, cuCassette: 1,
  cuBajoAcustico: 0.871, cuClave: 2.77, cuEspejismo: 1.99, cuArpegioNeon: 1, niNave: 2.22, niMuroNegro: 0.749, niCuartetoSordo: 2.77, niPulso: 4.02,
  niEstaticaAzul: 4.34, niCristalLento: 3.37, niAmenaza: 0.672, niGolpeCoro: 6.05, niCuerdaCorta: 11.8, niBocaAbierta: 3.9, niAlReves: 3.43, niOrganoLuz: 2.12,
  clVoltaje: 2.2, clAcido: 0.669, clTaurus: 0.82, clPortamento: 2.22, clProg: 0.467, clSintonia: 1, clJuguete: 3.47, clCuerdasPlastico: 2.1,
  clBarrido: 2.7, clClavicorde: 10.5, clFanfarria: 1.67, clLaser: 3, gaAlba: 0.318, gaSusurro: 0.352, gaCoroNave: 0.376, gaMonje: 0.354,
  gaRobot: 0.404, gaPatinada: 0.421, gaGigante: 1, gaDuende: 0.372, gaEspectro: 0.262, gaRadio: 1, gaVocales: 0.465, gaSoprano: 0.407,
  oxNocturno: 1.17, oxAutobus: 1.94, oxTriton: 1, oxCarrillon: 1.15, oxGong: 1.55, oxFlautaBambu: 1.87, oxSables: 0.89, oxMosaico: 1.99,
  oxOleaje: 1, oxTrompetas: 1.95, oxTeletipo: 1, oxOrganoSotano: 7.07, hxPrimerSol: 3.25, hxMadrugada: 2.93, hxBatalla: 12.2, hxCampanario: 2.38,
  hxGigantes: 0.561, hxHilandera: 1.76, hxVelo: 0.656, hxRadar: 2.61, hxMotorNoche: 0.685, hxInverno: 2.31, hxFeria: 2.46, hxDespegue: 4.62,
};
/** Sounds that go through the amplifier are evened out after it, in decibels, so its bite does not change. */
export const BANK_OUT = {
  vaMuralla: -3.5, vaPalma: -2.9, vaTormenta: -4.6, vaAmanecer: 2.1, vaBlusera: -1.2, vaHeroe: -3.1, vaTelefono: 3.4, vaDedosNoche: 2.5,
  vaOctavas: 1.8, vaAbismo: -1.1, vaDesierto: 0.8, vaAlReves: 1.5, grCristalRoto: 6.3, grPulgar: 7.9, grEmbestida: 2.9, clSintonia: 1.6,
  cuCassette: 3.6, cuArpegioNeon: 4.2, gaGigante: -0.4, gaRadio: 4.9, oxTeletipo: 12,
};
