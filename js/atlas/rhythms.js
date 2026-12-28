// Rhythms and timelines of the atlas, one character per pulse: X accent, x hit, o soft or open, - ghost, . rest.
// Row: id | name | family | place | pulses per beat | felt bpm | swing 0-60 | kit | lanes | groups | sure | source | note
const ROWS = `
tresillo|Tresillo|clave|cuba|2|80-130|0|cuba|bell:X..x..x.|3+3+2|a|toussaint|Tres golpes repartidos lo mejor posible en ocho. Está en la habanera, el reguetón y el rockabilly.
cinquillo|Cinquillo|clave|cuba|2|80-130|0|cuba|bell:X.xx.xx.|2+1+2+1+2|a|toussaint|El tresillo con dos golpes más. Llegó a Cuba con la contradanza y vive en el danzón y el merengue.
son|Clave de son 3-2|clave|cuba|4|85-110|0|cuba|bell:X..x..x...x.x...;low:......x......x..;high:..x.....x.....xx;shaker:x.o.x.o.x.o.x.o.|3+3+4+2+4|a|toussaint|La orquesta entera se ordena alrededor de estos cinco golpes, aunque nadie los toque.
son23|Clave de son 2-3|clave|cuba|4|85-110|0|cuba|bell:..x.x...X..x..x.;low:......x......x..;high:..x...xx..x...xx;shaker:x.o.x.o.x.o.x.o.|4+4+3+3+2|a|toussaint|La misma clave empezando por su otra mitad: cambia cómo respira la melodía.
rumba|Clave de rumba|clave|cuba|4|95-120|0|cuba|bell:X..x...x..x.x...;low:......x.....x...;high:..xx..x...xx..x.|3+4+3+2+4|a|toussaint|Solo un golpe se retrasa y todo se vuelve más inquieto. Es la clave del guaguancó.
montuno|Tumbao de salsa|bailecaribe|cuba|4|85-110|0|cuba|low:......x.......xx;high:..x...o.x.x...xx;bell:X...x.x.x...x.x.;shaker:x-x-x-x-x-x-x-x-|4+4+4+4|a|general|Congas, campana y bajo adelantado: el uno se siente, no se toca.
chachacha|Chachachá|bailecaribe|cuba|4|105-125|0|cuba|bell:X...x...X...x...;low:......x.......xx;high:..x...x...x...xx;shaker:x.xxx.xxx.xxx.xx|4+4+4+4|a|general|Nació en La Habana hacia 1953 para que el público no se perdiera: el paso da nombre al baile.
habanera|Habanera|bailecaribe|cuba|2|60-75|0|cuba|low:X..xx.x.;high:..x...x.|3+1+2+2|a|general|Un pie en La Habana y otro en Europa: pasó al tango, a la ópera y al ragtime.
merengue|Merengue|bailecaribe|rdominicana|4|120-160|0|cuba|low:X...x...X...x.xx;high:..xx..xx..xxx.xx;shaker:x.xxx.xxx.xxx.xx|4+4+4+4|m|general|Tambora, güira y acordeón. La güira no para nunca.
bachata|Bachata|bailecaribe|rdominicana|4|110-135|0|cuba|low:X.......X.....x.;high:x.x.x.x.x.x.X.xx;shaker:x.x.x.x.x.x.x.x.|4+4+4+4|m|general|Un martillo de bongó constante con el acento en el cuarto tiempo.
bomba|Bomba (sicá)|bailecaribe|puertorico|4|85-110|0|cuba|low:X.....x.X...x...;high:..xx..x...xx..x.;bell:x..x..x.x..x..x.|4+4+4+4|m|general|Tambores de barril de Puerto Rico que contestan al cuerpo de quien baila.
plena|Plena|bailecaribe|puertorico|4|95-120|0|cuba|low:X...x...X...x...;high:..x..xx...x..xx.;shaker:x.xxx.xxx.xxx.xx|4+4+4+4|m|general|Tres panderos y noticias del barrio cantadas.
reggaeton|Dembow|bailecaribe|puertorico|4|88-100|0|bateria|low:X...x...X...x...;high:...x..x....x..x.;shaker:x.x.x.x.x.x.x.x.|3+3+2|a|general|Un ritmo jamaicano que viajó por Panamá y Puerto Rico. Por debajo, otra vez el tresillo.
onedrop|One drop|jamaica|jamaica|4|65-80|20|bateria|low:........X.......;high:........X.......;shaker:x.x.x.x.x.x.x.x.|8+8|a|general|El primer tiempo se deja vacío: el peso cae en el tercero.
steppers|Steppers|jamaica|jamaica|4|65-85|15|bateria|low:X...x...X...x...;high:........X.......;shaker:x.x.x.x.x.x.x.x.|4+4+4+4|a|general|Bombo en los cuatro tiempos: el reggae que marcha.
soca|Soca|bailecaribe|trinidad|4|115-160|0|cuba|low:X...x...X...x...;high:...x..x....x..x.;bell:x.x.x.x.x.x.x.x.|3+3+2|m|general|Calipso con prisa de carnaval.
zouk|Zouk|bailecaribe|guadalupe|4|90-120|0|bateria|low:X.....x.X.....x.;high:...x..x....x..x.;shaker:x..xx..xx..xx..x|3+3+2|m|general|Antillas francesas: tresillo suave con caja electrónica.
samba|Samba|brasil|rio|4|90-110|12|brasil|low:o...X...o...X...;bell:X.x..x.x.x..x.x.;shaker:XxxXXxxXXxxXXxxX|3+2+2+3+2+2+2|a|toussaint|El surdo responde en el segundo tiempo y el tamborim dibuja encima.
bossa|Bossa nova|brasil|rio|4|60-80|0|brasil|bell:X..x..x...x..x..;low:X..xX..xX..xX..x;shaker:xoxoxoxoxoxoxoxo|3+3+4+3+3|a|toussaint|La cercanía a la clave es real, pero el último golpe llega antes.
baiao|Baião|brasil|nordeste|4|90-115|0|brasil|low:X..x....X..x....;high:......x.......x.;bell:x.xxx.xxx.xxx.xx|3+5|m|general|Zabumba, triángulo y acordeón: el nordeste entero en tres golpes.
maracatu|Maracatu|brasil|nordeste|4|80-100|8|brasil|low:X..x..x...x...x.;high:x.xxx.xxx.xxx.xx;bell:x..x..x...x..x..|3+3+4+4+2|m|general|Cortejos de Recife con tambores graves de cuerda. ⟦Las naciones de maracatu están ligadas a casas de candomblé y xangô.⟧
ijexa|Ijexá|brasil|bahia|4|85-105|0|brasil|bell:X.x.x..x.x.x..x.;low:X.....x.X.....x.;high:...x..x....x..x.|2+2+3+2+2+3+2|m|general|⟦Toque de candomblé que salió a la calle con los afoxés: su origen es religioso.⟧
candombe|Candombe|rioplata|rioplata|4|100-130|10|cuba|bell:X..x..x...x.x...;high:.xxx.xxx.xxx.xxx;low:X.....x...x.....|3+3+4+2+4|m|general|El chico calla en el tiempo y llena el resto; el piano y el repique conversan.
milonga|Milonga|rioplata|rioplata|2|80-110|0|cuba|low:X..xx.x.|3+3+2|a|general|El 3-3-2 que después heredó el tango moderno.
chacarera|Chacarera|andino|argentina|2|100-125|0|cuba|low:X..x..;high:..x.xx|3+3 / 2+2+2|m|general|Seis pulsos que se pueden contar de dos en dos o de tres en tres: ahí vive la danza.
cumbia|Cumbia|colombia|colombia|4|80-105|0|cuba|low:....x.......x...;high:..xx..xx..xx..xx;shaker:X.xxX.xxX.xxX.xx|2+1+1|a|general|El tambor llamador marca siempre a contratiempo.
currulao|Currulao|colombia|pacifico|3|95-120|0|africa|low:X..x.xX..x.x;high:.xx.x..xx.x.;shaker:x.xx.xx.xx.x|6+6|m|general|Seis por ocho con bombos, cununos, guasás y marimba.
joropo|Joropo|venezuela|venezuela|2|150-190|0|cuba|low:X...x.;high:..x.xx;shaker:X.xxx.|3+3 / 2+2+2|m|general|Arpa, cuatro y maracas en seis pulsos que pelean entre dos y tres.
festejo|Festejo|peru|peru|3|105-130|0|cuba|low:X..x..X.x...;high:..x.xx..x.xx;bell:x..x..x..x..|3+3+3+3|m|general|Cajón y quijada de la costa del Perú.
campana12|Campana de 12 (bembé)|africano|ghana|3|95-130|0|africa|bell:X.x.xx.x.x.x|2+2+1+2+2+2+1|a|toussaint|Siete golpes en doce. Se oye, girado, desde Ghana hasta Cuba y Brasil.
mpre|Campana mpre|africano|ghana|3|95-130|0|africa|bell:X.xx.x.xx.x.|2+1+2+2+1+2+2|a|toussaint|La misma rueda de doce empezada en otro punto.
aka|Ciclo de Centroáfrica 16|africano|congo|4|90-120|0|africa|bell:X.xx.x.x.xx.x.x.|2+1+2+2+2+1+2+2+2|a|toussaint|Nueve golpes en dieciséis, usado por pueblos de la República Centroafricana.
venda|Palmas venda|africano|sudafrica|3|100-130|0|africa|high:X..x.x..x.x.|3+2+3+2+2|a|toussaint|Patrón de palmas de canciones infantiles venda.
bendirtuareg|Bendir tuareg|africano|sahara|2|100-140|0|africa|low:X..xx...;high:.xx..xxx|2+1+1+1+1+1+1|m|toussaint|Siete golpes de ocho: el silencio es lo que se nota.
kuku|Kuku|africano|guinea|4|110-140|0|africa|high:X.xx..xxX.xx..xx;low:X.....x.X.x...x.;bell:x..x..xxx..x..xx|4+4+4+4|m|general|Danza de Guinea oriental. En su origen, regreso de la pesca.
djole|Djolé|africano|guinea|4|105-135|0|africa|high:X.xx.xx.x.x.xx..;low:x.....x.x...x...;bell:x..x..x..x..x.x.|4+4+4+4|m|general|Danza de máscara de la zona de Guinea y Sierra Leona, muy enseñada en los grupos de yembe.
afrobeat|Afrobeat|africano|nigeria|4|95-120|8|bateria|low:X..x..x...x.....;high:....x..-.-..x...;shaker:x.xxx.xxx.xxx.xx|3+3+4+6|a|general|Batería que conversa durante diez minutos sin repetirse del todo.
amapiano|Amapiano (log drum)|africano|sudafrica|4|108-115|10|bateria|low:X.....x..x..x...;high:....x.......x...;shaker:x.xxx.xxx.xxx.xx|6+3+3+4|m|general|El bajo es un tambor de tronco electrónico que baila entre los tiempos.
gnawa|Gnawa (galope)|africano|magreb|3|90-150|0|arabe|low:X.....x.....;high:x.xx.xx.xx.x|2+1|m|general|Hierros que pueden oírse en dos o en tres. ⟦Procede de noches rituales.⟧
maqsum|Maqsum|arabe|egipto|2|85-125|0|arabe|dt:DT.TD.T.|1+2+1+2+2|a|iqaa|El más común del pop y la danza árabes.
baladi|Baladi|arabe|egipto|2|75-105|0|arabe|dt:DD.TD.T.|1+2+1+2+2|a|iqaa|Como maqsum, con dos dum al empezar: más terrenal.
saidi|Saidi|arabe|egipto|2|90-115|0|arabe|dt:DT.DD.T.|1+2+1+2+2|a|iqaa|Ritmo del Alto Egipto, el del baile con bastón.
malfuf|Malfuf|arabe|egipto|4|100-140|0|arabe|dt:D..T..T.|3+3+2|a|iqaa|El 3-3-2 árabe: el mismo reparto que el tresillo.
ayyub|Ayyub|arabe|egipto|2|100-150|0|arabe|dt:D.DT|2+1+1|a|iqaa|Lento y luego cada vez más rápido. ⟦Se usa en el zar, un ritual de sanación.⟧
fallahi|Fallahi|arabe|egipto|4|100-130|0|arabe|dt:DkTkD.T.|1+1+1+1+2+2|a|iqaa|Ritmo campesino: maqsum al doble de velocidad.
wahda|Wahda|arabe|egipto|2|60-95|0|arabe|dt:D..T..T.|3+3+2|a|iqaa|Un solo dum por ciclo: deja mucho sitio a la voz.
samai|Samai thaqil|arabe|levante|2|60-100|0|arabe|dt:D..T.DDT..|3+2+2+3|a|general|Diez pulsos cojos de la música clásica árabe y otomana.
nawakht|Nawakht|arabe|levante|2|60-95|0|arabe|dt:D...T.D...T.T.|3+4|a|iqaa|Siete tiempos lentos de las muwashshahat.
awis|Awis|arabe|levante|2|110-150|0|arabe|dt:D.TD.TTDD.T|3+4+4|a|iqaa|Once pulsos.
dharafat|Dharafat|arabe|levante|2|110-150|0|arabe|dt:D..T..D.DDT..|3+3+4+3|a|iqaa|Trece pulsos: hay que caminarlo antes de tocarlo.
thurayya|Thurayya|arabe|levante|2|110-150|0|arabe|dt:D.T.T|2+2+1|a|iqaa|Cinco pulsos.
jurjina|Jurjina|arabe|mesopotamia|2|120-170|0|arabe|dt:D.TT.D.T..|3+2+2+3|a|iqaa|Diez pulsos muy queridos en Irak, Armenia y el Kurdistán.
katakufti|Katakufti|arabe|egipto|4|85-115|0|arabe|dt:DTTD.T.T|3+2+3|a|iqaa|Ocho pulsos repartidos 3-2-3.
aksak9|Karsilamas (9)|balcanes|turquia|2|180-260|0|balcan|low:X...x....;high:..x...xxx|2+2+2+3|a|toussaint|Nueve con el último paso más largo. Aksak quiere decir cojo.
ruchenitsa|Rachenitsa (7)|balcanes|bulgaria|2|180-260|0|balcan|low:X...x..;high:..x.xx.|2+2+3|a|toussaint|Siete corto-corto-largo: la danza nacional búlgara.
kopanitsa|Kopanitsa (11)|balcanes|bulgaria|2|200-280|0|balcan|low:X...x..x...;high:..x..xx..x.|2+2+3+2+2|m|general|Once pulsos con el largo en el centro.
paidushko|Paidushko (5)|balcanes|bulgaria|2|180-250|0|balcan|low:X.x..;high:.x..x|2+3|m|general|Cinco: un salto y un paso.
kalamatianos|Kalamatianós (7)|balcanes|grecia|2|120-170|0|balcan|low:X..x.x.;high:..x.x.x|3+2+2|a|general|Siete que empieza por el largo: así baila Grecia en corro.
zeibekiko|Zeibékiko (9)|balcanes|grecia|2|55-75|0|balcan|low:X...x.x.X...x.x.x.;high:..xx....xx..xx..xx|4+4+4+6|m|general|Nueve tiempos lentos para un baile solitario.
hora|Hora|balcanes|israel|4|110-150|0|balcan|low:X...x...;high:..x...xx|4+4|m|general|Corro de Rumanía y Moldavia que pasó a la música judía y a Israel.
teental|Tintal (16)|india|indianorte|2|60-160|0|india|low:X.x.x.x.X.x.........x.x.x.X.x.x.;high:x.x.x.x.x.x.x.X.o.o.x.x.x.x.x.x.|4+4+4+4|a|tala|Dieciséis tiempos. Las palmas van en el 1, 5 y 13; el 9 se deja abierto.
jhaptal|Jhaptal (10)|india|indianorte|2|60-120|0|india|low:X...x.x.....x.x.....;high:..x.....x.X...x.x.x.|2+3+2+3|m|tala|Diez tiempos partidos en 2+3+2+3.
rupak|Rupak (7)|india|indianorte|2|70-130|0|india|low:......X...x...;high:X.x.x...x...x.|3+2+2|m|tala|Siete tiempos que empiezan con gesto vacío en el uno.
keherwa|Keherwa (8)|india|indianorte|4|80-120|10|india|low:X..x..x.;high:..x.x..x|4+4|m|tala|El de las canciones y el cine.
aditala|Adi tala (8)|india|indiasur|4|65-100|0|india|low:X.......x...x...X...X...X...x...;high:..x.x.xx..x.x.xx..x...x...x.x.xx|4+2+2|a|tala|Ocho tiempos carnáticos contados con palma y dedos.
bhangra|Bhangra (chaal)|india|punjab|4|90-110|25|india|low:X..x..x.X..x..x.;high:x.xxx.xxx.xxx.xx|3+3+2|m|general|El dhol del Punyab con mucho swing.
lancaran|Lancaran (gamelán)|sudeste|java|2|70-110|0|gamelan|low:X...............;bell:....x...x...x...;high:..x...x...x...x.|4+4+4+4|m|general|Colotomía: cada gong marca un nivel del ciclo y el grande lo cierra.
kotekan|Kotekan (entrelazado)|sudeste|bali|4|110-140|0|gamelan|bell:X.xx.xx.x.xx.xx.;high:.x..x..x.x..x..x;low:X...............|3+3+2|m|general|Dos partes incompletas que juntas suenan a una sola imposible.
jungmori|Jungmori|corea|corea|1|80-110|0|corea|low:X.x..x..x...;high:..x.x..xX.xx|3+3+3+3|m|corea|Doce tiempos. En el pansori el acento del noveno sostiene la frase.
gutgeori|Gutgeori|corea|corea|3|55-75|0|corea|low:X.....x.....;high:..xx.x..xx.x|3+3+3+3|m|corea|Balanceo lento de danza.
matsuri|Matsuri bayashi|japon|japon|4|95-130|15|japon|low:X...x.x.X...x.x.;high:..xx...x..xx..xx|4+4|m|general|Tambor grande y pequeño de fiesta de barrio.
vals|Vals|europa|austria|2|140-190|0|europa|low:X.....;high:..x.x.|2+2+2|a|general|El uno pesa y los otros dos giran. En Viena, el segundo llega un poco antes.
polca|Polca|europa|bohemia|2|105-125|0|europa|low:X.x.;high:.x.x|2+2|a|general|Bohemia, años 1830. De ahí a Texas, México y Paraguay.
mazurca|Mazurca|europa|polonia|2|120-170|0|europa|low:X.....;high:..X.x.|2+2+2|a|general|Tres tiempos con el acento fuera del primero.
jig|Jig|europa|irlanda|3|110-130|10|europa|low:X..x..;high:..x..x|3+3|a|general|Seis pulsos: el de en medio apenas se oye.
reel|Reel|europa|escocia|4|100-120|12|europa|low:X...x...;high:..x...x.|4+4|a|general|Corcheas continuas con un leve balanceo.
buleria|Bulería|flamenco|andalucia|2|190-260|0|flamenco|low:X.....x.....x...x...x...;high:..x.x...x.x...x...x...x.|3+3+2+2+2|a|flamenco|Doce tiempos con acentos en 12, 3, 6, 8 y 10.
solea|Soleá|flamenco|andalucia|2|90-120|0|flamenco|low:....X.....X...X...X...X.;high:x.x...x.x...x...x...x...|3+3+2+2+2|a|flamenco|Los mismos doce, lentos, contados desde el uno: acentos en 3, 6, 8, 10 y 12.
tangoflam|Tangos flamencos|flamenco|andalucia|4|75-100|0|flamenco|low:....X.x.X...X...;high:..x...x...x...x.|4+4|m|flamenco|Cuatro tiempos con el primero callado.
swing|Swing|popular|nuevaorleans|3|120-220|0|bateria|ride:X..x.xX..x.x;high:...o.....o..;low:x..x..x..x..|3+3+3+3|a|general|La corchea no es recta ni es tresillo exacto: cambia con la velocidad.
secondline|Second line|popular|nuevaorleans|4|90-115|30|bateria|low:X..x..x...x.x...;high:x.xx.xx.x.xXx.xx|3+3+4+2+4|m|general|Desfile de Nueva Orleans: una clave caribeña con botas de marcha.
shuffle|Shuffle|popular|misisipi|3|90-140|0|bateria|low:X..x..X..x..;high:...X.....X..;ride:x.xx.xx.xx.x|3+3+3+3|a|general|Cada tiempo partido en tres con el de en medio callado.
backbeat|Backbeat de rock|popular|tennessee|4|100-150|0|bateria|low:X.......X.x.....;high:....X.......X...;ride:x.x.x.x.x.x.x.x.|4+4+4+4|a|general|Caja en el dos y el cuatro.
funk|Funk|popular|nuevayork|4|92-115|10|bateria|low:X.x....x..x.....;high:....X..-.-..X..-;ride:x.x.x.x.x.x.x.x.|4+4+4+4|a|general|Todo empuja hacia el uno siguiente.
amen|Breakbeat|popular|inglaterra|4|155-175|0|bateria|low:X.x.......xx....;high:....X..x.x..X..x;ride:x.x.x.x.x.x.x.x.|4+4+4+4|a|general|Batería de funk cortada y acelerada: la base del jungle y el drum and bass.
fourfloor|Cuatro por cuatro|popular|chicago|4|118-132|0|bateria|low:X...X...X...X...;high:....x.......x...;ride:..X...X...X...X.|4+4+4+4|a|general|Bombo en cada tiempo y platillo abierto en medio.
boombap|Boom bap|popular|nuevayork|4|84-98|22|bateria|low:X.....xX..x.....;high:....X.......X...;ride:x.x.x.x.x.x.x.x.|4+4+4+4|a|general|Muestreado, con la caja un poco tarde.
trap|Trap|popular|atlanta|4|130-160|0|bateria|low:X......x..x.....;high:........X.......;ride:x.x.x.xxx.x.xxxx|8+8|a|general|Se siente a la mitad: caja en el tres y platos que se subdividen.
twostep|Two-step (UK garage)|popular|inglaterra|4|128-136|28|bateria|low:X.........x.....;high:....X.......X..-;ride:..x...x...x..xx.|4+4+4+4|a|general|Quita bombos al house y llena los huecos de swing.
motorik|Motorik|popular|alemania|4|130-165|0|bateria|low:X.x...x.X.x...x.;high:....X.......X...;ride:x.x.x.x.x.x.x.x.|4+4+4+4|m|general|Carretera sin fin de los setenta alemanes.
blast|Blast beat|popular|noruega|4|180-220|0|bateria|low:X.x.x.x.x.x.x.x.;high:.x.x.x.x.x.x.x.x;ride:x...x...x...x...|4+4+4+4|m|general|Bombo y caja se turnan tan rápido que el ritmo se vuelve textura.
fase|Palmas en fase|siglo20|nuevayork|2|140-180|0|africa|high:XXX.XX.X.XX.|4+3+2+3|m|general|Un patrón de doce que una persona desplaza un pulso cada cierto tiempo hasta volver.
isorritmo|Talea isorrítmica|siglo20|francia|2|80-120|0|europa|low:X...x.x...x...|4+2+4+4|m|general|Idea del siglo XIV: un ritmo fijo de una medida y una melodía de otra que tardan en coincidir.
peonico|Pie crético (5)|europa|grecia|2|80-130|0|europa|low:X....;high:...x.;bell:x.xx.|2+1+2|m|general|Largo, corto, largo: cinco tiempos que salen de medir las sílabas. Así está escrito el Primer himno délfico.
modoprimero|Primer modo rítmico|europa|francia|3|60-85|0|europa|low:X.....;high:x.xx.x|2+1+2+1|m|general|Largo y corto, una y otra vez. Fue el patrón más usado cuando en París empezaron a escribir el ritmo.
zarabanda|Zarabanda|europa|espana|2|55-75|0|europa|low:X.....;high:..X...;bell:x.x.x.|2+2+2|m|general|Tres tiempos lentos, con frecuencia apoyados en el segundo. Empezó como baile vivo y acabó solemne.
fadocorrido|Fado corrido|europa|portugal|4|70-100|0|europa|low:X...x...;high:..x...x.|4+4|m|general|Dos tiempos: el bajo pisa y el acorde contesta. La voz se retrasa y adelanta por encima.
runo|Runo (5/4)|europa|finlandia|2|90-130|0|europa|low:X.........;high:xxxxxxx.x.|2+2+2+2+2|m|general|Cinco tiempos: seis sílabas cortas y dos largas. El compás más común de los cantos del Kalevala.
yuanban|Yuanban|china|china|4|80-120|0|china|bell:X...o...;low:X.......;high:....x.x.|4+4|m|general|El paso medio de la ópera: un tiempo fuerte, que marca la claqueta, y otro débil. Hay versiones lentas, rápidas y libres.
ching|Ciclo del ching|sudeste|tailandia|2|70-120|0|tailandia|bell:o...X...;low:....x..x|4+4|m|general|Los címbalos pequeños llevan el tiempo: golpe abierto y suave, golpe cerrado y fuerte. El peso cae al final.
reng|Reng (6/8)|persa|iran|3|60-95|0|iran|low:X..x..;high:..xx.x|3+3|m|general|La danza de seis que suele cerrar una interpretación clásica en Irán.
hosho|Hosho|africano|zimbabue|3|90-125|0|hosho|shaker:xXoxXoxXoxXo|3+3+3+3|m|general|Dos sonajas de calabaza. En muchos toques pesa el segundo golpe de cada tres, y eso levanta a la mbira.
amadindaseis|Encaje de amadinda|africano|uganda|2|120-160|0|africa|low:X.x.x.x.x.x.;high:.x.x.x.x.x.x|2+2+2+2+2+2|m|general|Dos personas tocan turnándose nota a nota, sin pisarse nunca. Lo que oyes es la suma.
kpanlogo|Kpanlogo|africano|ghana|4|95-125|0|africa|bell:X..x..x...x.x...;shaker:x.x.x.x.x.x.x.x.|3+3+4+2+4|m|general|La campana del kpanlogo de Acra. Es el mismo reparto que en Cuba se llama clave de son.
bolero|Bolero cubano|bailecaribe|cuba|4|75-105|0|cuba|low:X...........x.x.;high:x.o.x.o.x.o.x.o.;shaker:x.xxx.xxx.xxx.xx|4+4+4+4|m|general|Lento y mecido, primo de un son tranquilo. Las maracas no paran y la tumbadora habla al final.
merenguevallenato|Merengue vallenato|colombia|colombia|3|100-130|0|cuba|low:X..x..;high:..xx.x;shaker:xxxxxx|3+3|m|general|Seis por ocho. Comparte nombre con el merengue dominicano, pero es otro ritmo.
huayno|Huayno|andino|andes|4|75-105|0|andes|low:X...X...;high:..xx..xx|2+1+1|m|general|Un golpe fuerte y dos cortos detrás. El baile más extendido de los Andes.
sonjalisco|Son jalisciense|mexico|jalisco|2|180-230|0|europa|low:X..X..X.X.X.;high:.xx.xx.x.x.x|3+3+2+2+2|m|general|Un compás de seis por ocho y otro de tres por cuatro, y vuelta a empezar. Esa duda es el son.
pulsocine|Pulso de cine|popular|california|4|80-120|0|japon|low:X.....x.X.....x.;shaker:x.x.x.x.x.x.x.x.|6+2|m|general|Tambores graves y cuerdas cortas que empujan sin llegar a ser baile.
`;
export const RHYTHM_FAMILIES = { china: 'China', persa: 'Irán', mexico: 'México', clave: 'Claves', bailecaribe: 'Baile caribeño', jamaica: 'Jamaica', brasil: 'Brasil', rioplata: 'Río de la Plata', andino: 'Argentina andina', colombia: 'Colombia', venezuela: 'Venezuela', peru: 'Costa del Perú', africano: 'África', arabe: 'Iqa’at árabes', balcanes: 'Balcanes, Grecia y Turquía', india: 'Talas y baile de la India', sudeste: 'Gamelán', corea: 'Corea', japon: 'Japón', europa: 'Danza europea', flamenco: 'Flamenco', popular: 'Popular grabada', siglo20: 'Ideas de compositor' };

// Which recorded sound plays each lane. Values are kit piece names of the app or plain drum kinds.
export const KITS = {
  cuba: { bell: 'bloque-alto', low: 'tumba', high: 'conga', shaker: 'cabasa', ride: 'cowbell' },
  brasil: { bell: 'bloque-alto', low: 'tumba', high: 'bongo-alto', shaker: 'cabasa', ride: 'agogo' },
  africa: { bell: 'agogo', low: 'tumba', high: 'bongo-alto', shaker: 'cabasa', ride: 'cowbell' },
  arabe: { D: 'tumba', T: 'bongo-alto', k: 'rim', low: 'tumba', high: 'pandereta', bell: 'triangulo', shaker: 'pandereta' },
  balcan: { low: 'tumba', high: 'rim', bell: 'pandereta', shaker: 'pandereta' },
  india: { low: 'bongo-bajo', high: 'bongo-alto', bell: 'triangulo', shaker: 'cascabel' },
  gamelan: { low: 'tumba', high: 'triangulo', bell: 'agogo-bajo', shaker: 'cascabel' },
  corea: { low: 'tumba', high: 'rim', bell: 'bloque-alto', shaker: 'cascabel' },
  china: { low: 'bongo-bajo', high: 'rim', bell: 'bloque-alto', shaker: 'cascabel' },
  iran: { low: 'tumba', high: 'bongo-alto', bell: 'triangulo', shaker: 'pandereta' },
  tailandia: { low: 'tumba', high: 'rim', bell: 'triangulo', shaker: 'cascabel' },
  hosho: { low: 'tumba', high: 'rim', bell: 'cabasa', shaker: 'cabasa' },
  andes: { low: 'tumba', high: 'rim', bell: 'triangulo', shaker: 'cabasa' },
  japon: { low: 'tumba', high: 'rim', bell: 'bloque-alto', shaker: 'cascabel' },
  europa: { low: 'tumba', high: 'pandereta', bell: 'triangulo', shaker: 'pandereta' },
  flamenco: { low: 'tumba', high: 'palma-sola', bell: 'chasquido', shaker: 'palma-dedos' },
  bateria: { low: 'kick', high: 'snare', ride: 'hat', shaker: 'hat', bell: 'cowbell' },
};
const LEVEL = { X: 1, x: 0.78, o: 0.5, '-': 0.32, D: 1, T: 0.85, k: 0.5 };

export const RHYTHMS = ROWS.trim().split('\n').map((line) => {
  const [id, name, family, place, beat, bpm, swing, kit, raw, groups, sure, src, note] = line.split('|');
  const lanes = {};
  for (const part of raw.split(';')) {
    const [lane, text] = part.split(':');
    // One line may carry both hands of a goblet drum: D low, T rim, k the light rim stroke.
    const split = lane === 'dt' ? { D: 'D', T: 'T', k: 'k' } : null;
    if (!split) lanes[lane] = [...text].map((c) => LEVEL[c] ?? 0);
    else for (const k of 'DTk') if (text.includes(k)) lanes[k] = [...text].map((c) => (c === k ? LEVEL[k] : 0));
  }
  const pulses = Math.max(...Object.values(lanes).map((l) => l.length));
  const [lo, hi] = bpm.split('-').map(Number);
  return { id, name, family, place, beat: +beat, pulses, bpm: [lo, hi], swing: +swing, kit, lanes, groups, sure, src, note };
});
export const rhythmById = (id) => RHYTHMS.find((r) => r.id === id);

// The app counts sixteenths of its own tempo. `grain` is how many of those steps one pulse takes and
// `bpm` the tempo to store so the pulses are felt at `felt` beats per minute.
export function seatRhythm(r, felt = (r.bpm[0] + r.bpm[1]) / 2) {
  let grain = r.beat >= 3 ? 1 : 2;
  if (r.beat === 1) grain = 4;
  let bpm = (felt * r.beat * grain) / 4;
  while (bpm > 200 && grain > 1) { grain /= 2; bpm /= 2; }
  while (bpm < 50) { grain *= 2; bpm *= 2; }
  return { grain, bpm: Math.round(bpm), steps: r.pulses * grain };
}
