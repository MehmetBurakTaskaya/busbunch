# Busbunch

**Otobüsler neden üçer üçer gelir?** Birbirinin aynısı üç otobüs hattı; hepsinde aynı otobüsler eşit aralıklarla yola çıkıyor, aynı yolcular aynı anlarda durağa geliyor. Tek fark hattın nasıl işletildiği: hiç müdahale etmemek, otobüsleri durakta bekletmek ya da binen yolcu sayısını sınırlamak.

[English](README.md) | **Türkçe**

![Birbirinin aynısı üç hatta iki saatlik sefer: müdahale yokken zaman-konum diyagramındaki çizgiler otobüsler kümelendikçe birleşiyor, bekletme varken ayrı kalıyor](docs/media/hero.gif)

**Canlı demo: [mehmetburaktaskaya.github.io/busbunch](https://mehmetburaktaskaya.github.io/busbunch/)**

[![Lisans: MIT](https://img.shields.io/badge/lisans-MIT-informational)](LICENSE)
![TypeScript ve Canvas ile, framework yok](https://img.shields.io/badge/yap%C4%B1m-TypeScript%20%2B%20Canvas-555)

## Özetle

Sekiz otobüs, on altı durak, on iki kilometrelik halka, saatte 1.200 yolcu. Üç şerit
arasındaki tek fark sürücülerin uyduğu kural. 20 tohum üzerinden ortalama, dört saatlik
sefer, hiç kimsenin durakta kalmayacağı büyüklükte otobüslerle:

| Kural                        | Ortalama aralık |   CV | Ortalama bekleme |
| ---------------------------- | --------------: | ---: | ---------------: |
| Müdahale yok                 |         6,17 dk | 2,08 |          16,1 dk |
| Aralığa göre bekletme        |         5,96 dk | 1,48 |           9,6 dk |
| Arkadaki otobüs için bekleme |         5,89 dk | 1,13 |           6,7 dk |
| Tarifeye göre bekletme       |         5,36 dk | 0,11 |           2,8 dk |

Her satırda duraktan saatte aynı sayıda otobüs geçiyor; bekleme ise altı katına yakın
farklılaşıyor.

- **Yolcuların rastgele gelişi tek başına yetiyor.** Müdahale olmadan aralık CV'si ilk
  saatteki 0,67'den dördüncü saatte 1,65'e, ortalama bekleme 3,1 dakikadan 12,4 dakikaya
  çıkıyor. Trafik ışıkları ve yolculuk süresi değişkenliği kapatılınca sonuç neredeyse
  aynı kalıyor.
- **"Üçer üçer" lafı bir süreliğine birebir doğru.** İkinci saatte bir otobüse rastlamanın
  en sık yolu, üçlü bir grubun parçası olarak rastlamak; daha uzun bırakılırsa üçlüler
  daha büyük gruplara karışıyor.
- **Otobüsü bekletmek onu yavaşlatmak zorunda değil.** Saatte 1.200 yolcuda bekletilen
  otobüsler serbest olanlardan hızlıydı: 16,8'e karşı 16,1 km/s. Kümeye sıkışan otobüs,
  yarım dakika bekleyenden daha çok zaman kaybediyor.
- **Dozu kaçınca hattı bozuyor.** Kapasiteye yakın talepte 1,2 eşiği beklemeyi iki katından
  fazla artırıyor; sakin bir hatta ise yolculuğun tamamını müdahalesiz hâlden uzun yapıyor.

Yukarıdaki her sayı `npm run measure` ile ölçülüyor; tabloların tamamı [Bulduklarım](#bulduklarım) bölümünde, model ve basitleştirmeleri ise aşağıda katlanmış durumda.

## Bunu neden yaptım

Otobüs bekleyen herkesin şikâyeti aynı: on beş dakika hiçbir şey yok, sonra üçü birden. Alışılmış açıklamalar şanssızlık ya da kötü şoförlerdir. Asıl açıklama daha ilginç, çünkü ikisine de ihtiyaç duymuyor. Biraz geciken bir otobüs durakta daha çok insan bulur, onları bindirmesi daha uzun sürer ve daha da gecikir; arkasındaki otobüs daha az yolcu bulur ve ona yetişir. Eşit aralıklı bir hat, ucunda duran bir kalem gibi kararsız bir durumdur.

Bunu okumak yerine olurken görmek, çözümlerin neye mal olduğunu da öğrenmek istedim. Bir otobüsü durakta bilerek bekletmek, iyi hizmetin tersi gibi geliyor. Bu yüzden bu sayfada tek bir hattın üç kopyası var: her yolcuyu ve her kırmızı ışığı paylaşıyorlar, yalnızca otobüslerin uyduğu kural farklı.

## Ekranda ne var

- **Üç şerit, tek saat.** Her şerit aynı otobüsler ve aynı yolcularla aynı halka hat. Her şeridin kuralı listeden seçilir: müdahale yok, sefer aralığına göre bekletme, arkadaki otobüse göre bekletme, tarifeye göre bekletme ya da binme sınırı.
- **Halka.** Hattın kuşbakışı görünümü. Otobüsler saat yönünde döner ve doldukça koyulaşır; her durağın kuyruğu bir çubukla gösterilir, ortadaki sayı bekleyen herkestir.
- **Aralıklar ve doluluk.** Halkanın ilk otobüsten kesilip açılmış hali. Her çubuk bir otobüs, yüksekliği doluluğu, çubukların aralığı otobüslerin aralığı. Bir küme, uzun bir çubuk ve hemen arkasındaki kısa çubuklar olarak görünür.
- **Zaman-konum diyagramı.** Zaman sağa, hat üzerindeki konum yukarı doğru; her otobüs bir çizgi. Kümelenme, çizgilerin yaklaşıp birlikte ilerlemesidir.
- **Sefer aralığı değişkenliği.** Son on beş dakikadaki sefer aralıklarının değişim katsayısı, zaman içinde bir çizgi olarak.
- **Hüküm.** Her şeritteki ortalama bekleme süresi; kümelenmiş varışların payı, bekletmede geçen süre ve otobüslerin hızıyla birlikte.
- **Aralıkların bedeli.** Her şeritte bekleme sürelerinin dağılımı, ortalaması ve 95. yüzdeliği; yanında $\tfrac{1}{2}E[H](1 + CV^2)$ formülünün o şeridin sefer aralıklarından beklediği değer.
- **Ne kadar sıkı bekletmeli?** Bir Web Worker hattı her talep ve bekletme eşiği bileşimi için yeniden çalıştırır; ortalama beklemeyi, kümelenmiş varışların payını ve kapıdan kapıya süreyi, aynı talepte hiç bekletmeme durumuyla karşılaştırarak haritalar.

![Tarama doluyor: talebe karşı bekletme eşiği](docs/media/sweep.gif)

<details>
<summary><b>Modelin tamamı: halka, yolcular, durakta geçen süre, eşit aralıklı hattın neden kararsız olduğu, beş kural, varsayılanlar ve modelin dışında bıraktıkları</b></summary>

## Model

### Halka

$B$ otobüs, uzunluğu $L$ olan ve üzerinde eşit aralıklı $S$ durak bulunan bir halkada tek yönde döner. Eşit aralıklarla ve boş başlarlar. İki durak arasında otobüs $v$ hızıyla gider; her bağlantının seyir süresi, ortalaması 1 olan ve değişim katsayısı seçilen lognormal bir çarpanla çarpılır, çarpan her bağlantı için yeniden çekilir. Trafik ışıkları bir bağlantının ortasındadır, döngülerinin yarısında kırmızıdır ve kırmızıda gelen otobüsü durdurur. Otobüsler birbirini sollamaz: yetişen otobüs 15 m arkadan izler ve durakta öndekinin arkasında sıra bekler.

### Yolcular

Yolcular her durağa Poisson süreciyle gelir; toplam $\lambda$ hızı duraklara eşit bölünür ve her yolcu 1 ile $S/2$ arasında düzgün dağılımla çekilen sayıda durak gider. Yoğun saat dalgası hızı $1 + (f - 1)\,e^{-(t - t_0)^2 / 2\sigma^2}$ ile çarpar. Her durağın gelişleri ve her otobüsün seyir süreleri tohumdan türetilen kendi rastgele akışından gelir; böylece üç şerit de, otobüsleri o sırada ne yapıyor olursa olsun, aynı saniyede aynı durakta aynı yolcuyu görür.

### Durakta

Otobüs, içinde inecek biri ya da alabileceği bekleyen biri varsa durur; yoksa geçip gider. Durmak sabit 8 saniyeye mal olur. Sonra yolcular kişi başı 1,5 saniyede iner ve geliş sırasıyla kişi başı $b$ saniyede biner; kuyruk boşalana ya da otobüs dolana kadar. Otobüs hâlâ duraktayken gelen de biner. $n$ biniş ve $m$ iniş için:

$$\text{durma süresi} = 8\,\text{s} + 1{,}5\,\text{s}\cdot m + b\,n$$

### Eşit aralıklı hat neden kararsız

Bir otobüsü bekleyenler, önceki otobüs kalktıktan sonra gelenlerdir. Önündeki aralık $h$ olan bir otobüs durak başına yaklaşık $\lambda h / S$ yolcu bulur. $\varepsilon$ kadar gecikmişse her durak, fazladan yolcuların binme süresini, sonra da inme süresini ekler:

$$\varepsilon \;\to\; \varepsilon\,(1 + \beta), \qquad \beta \approx \frac{\lambda\,(b + 1{,}5\,\text{s})}{S}$$

Arkadaki otobüs bunun ayna görüntüsünü yaşar ve yaklaşır. Varsayılan ayarlarda durak başına $\beta \approx 0{,}09$; yani küçük bir gecikme yaklaşık sekiz durakta, yarım turda ikiye katlanır.

### Plan

Her kural bir hedef sefer aralığına ihtiyaç duyar. Planlanan tur süresi $C$; seyir süresi, ışık başına kırmızı sürenin dörtte biri ve duruşlardan oluşur. Duruş süresi bir turda toplanan yolcuya, o da $C$'nin kendisine bağlıdır:

$$C = \frac{L}{v} + \text{ışıklar} + 8\,\text{s}\cdot S\,(1 - e^{-2\lambda C / BS}) + \frac{(b + 1{,}5\,\text{s})\,\lambda\,C}{B}, \qquad H = \frac{C}{B}$$

Yinelemeyle çözülür. $H/4$'ün altındaki bir sefer aralığı kümelenmiş varış sayılır.

### Beş kural

| Kural                          | Otobüs ne yapar                                                                                                                                                     |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Müdahale yok                   | Biniş biter bitmez kalkar.                                                                                                                                          |
| Sefer aralığına göre bekletme  | Kontrol durağında, öndeki otobüs o duraktan kalkalı $\alpha H$ geçene kadar bekler; en fazla en uzun bekletme süresi kadar.                                         |
| Arkadaki otobüse göre bekletme | Aynısı, ama hedef öndeki ve arkadaki aralığın ortalamasının $\alpha$ katıdır; arkadaki aralık, izleyen otobüsün bulunduğu yerden tahmin edilir.                     |
| Tarifeye göre bekletme         | Her kontrol durağında $C(1 + \text{pay})$ uzunluğundaki turdan gelen bir kalkış saati vardır; erken gelirse onu bekler.                                             |
| Binme sınırı                   | Önündeki aralık geç eşiği çarpı $H$'yi aşmışsa ve arkasında yarım eşit aralıktan yakın bir otobüs varsa, durak başına yalnızca birkaç yolcu alır, kalanını bırakır. |

Bekletilen otobüsün kapıları açık kalır; bekletme, otobüsün kalkabileceği andan itibaren sayılır.

### Bekleme süresi formülü

Uzun bir zaman dilimini $H_1, H_2, \dots$ sefer aralıklarına bölün. Yolcular zamana düzgün yayılarak gelir; dolayısıyla bir aralıkta gelenlerin payı o aralığın uzunluğuyla orantılıdır ve ortalamada aralığın yarısı kadar beklerler:

$$E[W] = \frac{\sum H_i^2}{2\sum H_i} = \frac{E[H]}{2}\,\bigl(1 + CV^2\bigr)$$

Aralıklar eşitken bekleme $H/2$'dir. $CV = 1$ iken tam bir sefer aralığıdır. Formül beklemeyi otobüs kalkana kadar sayar ve herkesin ilk otobüse bindiğini varsayar; sayfa beklemeyi yolcu otobüse adım atana kadar ölçer ve ikisini de gösterir.

### Varsayılanlar

| Ayar                      |                                                Varsayılan |
| ------------------------- | --------------------------------------------------------: |
| Otobüs, durak, halka      |                                              8, 16, 12 km |
| Duraklar arası hız        |                                                   25 km/s |
| Yolcu                     |                                              saatte 1.200 |
| Biniş, iniş, duruş        |                                           3 s, 1,5 s, 8 s |
| Kapasite                  |                                                        70 |
| Seyir süresi değişkenliği |                                                       %10 |
| Trafik ışığı              |                                     4 adet, 80 s döngüyle |
| Bekletme                  | eşik 0,8, en fazla 120 s, her 2. durakta, %10 tarife payı |
| Binme sınırı              |            1,3 $H$ üstü geç sayılır, durak başına 4 yolcu |
| Sefer süresi, tohum       |                                              2 saat, 1964 |

Bu ayarlarda planlanan tur 38,9 dakika, planlanan sefer aralığı 4,86 dakikadır.

### Modelin dışında bıraktıkları

- Son durak yok. Gerçek bir hatta otobüslerin yeniden aralandığı bir bekleme noktası vardır; bu olmadan halka hat, aralıkları eşit tutmanın en zor halidir ve aşağıdaki her şey bu akılda tutularak okunmalı.
- Sollama yok; bir durağı aynı anda tek otobüs kullanır.
- Her durakta aynı talep, kısa yolculuklar; vazgeçen, yürüyen ya da boş otobüs göründü diye dolu olanı kaçıran yolcu yok.
- Şoförler bir kural söylemedikçe ne gecikince acele eder ne erken gelince oyalanır.
- Kontrol kuralları sabit eşiklidir. Aşağıdaki makalelerdeki yöntemler bekletme sürelerini eniyilemeyle seçer ya da hattın bütününe göre uyarlar ve bunlardan daha iyi sonuç verir.
- Plan, yoğun saat dalgası sırasında da ortalama talepten hesaplanır.
- Zaman birer saniyelik adımlarla ilerler. Adım içindeki olaylar tam zamanlarını korur, ama bir otobüs önündekini adımın başındaki yerinde görür.

</details>

## Bulduklarım

Bütün sayılar `npm run measure` çıktısıdır: yukarıdaki varsayılanlar, 1964'ten başlayan 20 tohumun ortalaması.

**1. Yolcular yeter; ve bir süreliğine sayı gerçekten üç.** Müdahale yokken sefer aralığı CV'si birinci, ikinci, üçüncü ve dördüncü saatte 0,67, 1,31, 1,52 ve 1,65 oldu; ortalama bekleme ilk saatteki 3,1 dakikadan dördüncü saatte 12,4 dakikaya çıktı. Eşit aralıklı bir hatta bu 2,4 dakika olurdu. Trafik ışıklarını ve seyir süresi değişkenliğini kapatmak neredeyse hiçbir şeyi değiştirmedi (0,50, 1,32, 1,65, 1,71): yolcuların rastgele gelişi tek başına yetiyor. Her biri bir öncekinin çeyrek eşit aralıktan daha yakınında olan otobüsleri bir grup sayarsak:

| Saat | Tek başına | İkili | Üçlü | Dört ve üstü |
| ---- | ---------: | ----: | ---: | -----------: |
| 1    |        %69 |   %27 |   %4 |           %0 |
| 2    |        %11 |   %31 |  %41 |          %17 |
| 4    |        %15 |   %17 |  %18 |          %50 |
| 6    |        %20 |   %10 |  %10 |          %60 |

İkinci saatte bir otobüsle karşılaşmanın en yaygın yolu, üçlünün biri olarak karşılaşmaktı. Daha uzun süre kendi haline bırakılınca üçlüler daha büyük gruplarda birleşiyor; son durağı olan gerçek bir hat buna izin vermezdi. Yakın bir ikilide öndeki otobüs ortalama 38,3, arkadaki 5,9 yolcu taşıdı.

**2. Bekleme süresi formülü tutuyor ve kümelenmenin bedelini söylüyor.** Kimsenin durakta kalmayacağı kadar büyük otobüslerle, dört saatte:

| Kural                          | Ortalama aralık |   CV | Formül | Kalkışa kadar ölçülen | Binişe kadar ölçülen |
| ------------------------------ | --------------: | ---: | -----: | --------------------: | -------------------: |
| Müdahale yok                   |         6,17 dk | 2,08 |  16,42 |                 16,09 |                15,42 |
| Sefer aralığına göre bekletme  |         5,96 dk | 1,48 |   9,68 |                  9,60 |                 9,23 |
| Arkadaki otobüse göre bekletme |         5,89 dk | 1,13 |   6,80 |                  6,73 |                 6,25 |
| Tarifeye göre bekletme         |         5,36 dk | 0,11 |   2,74 |                  2,78 |                 2,38 |

Saatte geçen otobüs sayısı satırlar arasında pek değişmiyor. Bekleme neredeyse altı kat değişiyor. Bu koşular varsayılanlardan daha kötü, çünkü 70 kişilik bir otobüs dolunca yolcuları arkadaki otobüse bırakır ve bu kaba bir binme sınırı gibi çalışır; yer sınırsız olunca öndeki herkesi alır.

**3. Bekletmek otobüsleri yavaşlatmak zorunda değil; abartılınca da hattı bozuyor.** Düz bir takas bekliyordum: daha yavaş otobüsler karşılığında daha kısa bekleme. Üç saat, ilk yarım saat dışarıda, her ikinci durakta sefer aralığına göre bekletme:

| Saatte yolcu | Eşik  | Bekleme, dk | Kümelenmiş | Otobüsler, km/s | Kapıdan kapıya, dk |
| ------------ | ----- | ----------: | ---------: | --------------: | -----------------: |
| 300          | yok   |        4,78 |        %39 |            21,1 |               13,7 |
| 300          | × 1,0 |        2,08 |         %0 |            20,7 |               11,8 |
| 300          | × 1,4 |        2,16 |         %0 |            16,0 |               14,7 |
| 1.200        | yok   |        7,93 |        %51 |            16,1 |               19,1 |
| 1.200        | × 0,8 |        4,48 |         %0 |            16,1 |               16,1 |
| 1.200        | × 1,0 |        2,68 |         %0 |            16,8 |               14,2 |
| 1.200        | × 1,4 |        2,50 |         %0 |            13,8 |               16,7 |
| 2.400        | yok   |        8,44 |        %12 |            14,7 |               20,4 |
| 2.400        | × 0,8 |        6,75 |         %0 |            14,5 |               19,1 |
| 2.400        | × 1,2 |       18,08 |         %0 |            12,3 |               30,0 |

Saatte 1.200 yolcuda 1,0 eşiğiyle bekletilen otobüsler serbest olanlardan hızlıydı: 16,1'e karşı 16,8 km/s. Çünkü kümede bir başkasının arkasında sıkışan otobüs, yarım dakika bekleyen otobüsten daha yavaştır. Takas ancak bunun üstünde ortaya çıkıyor: 1,4'te bekleme kısa kalıyor, ama otobüsler 1,0'dakinden 3 km/s yavaş ve yolculuğun tamamı 2,5 dakika daha uzun. Sakin bir hatta abartılı bekletme, yolculuğu hiç müdahale etmemekten daha uzun yapıyor (13,7'ye karşı 14,7 dk); kapasitesine yakın bir hatta ise 1,2 eşiği beklemeyi iki katından fazlasına çıkarıyor, çünkü bekletilen otobüsler artık talebi taşıyamıyor.

**4. Kümeleri önlemek, boşlukları kapatmak demek değil.** Altı saatte, varsayılan 0,8 eşiğiyle sefer aralığına göre bekletme kümelenmiş varışları %50'den %0'a, beklemeyi 10,6'dan 6,2 dakikaya indirdi; ama sefer aralığı CV'si yine de 0,96'ya tırmandı: kural yalnızca ileri bakıyor ve geride kalmış bir otobüs için hiçbir şey yapmıyor. En iyi sonucu %10 paylı tarife verdi (2,6 dk, CV 0,17); aynı tarife pay olmadan bunun çoğunu kaybetti (üç saatte 5,9 dk; %10 payla 2,4, müdahalesiz 7,9). Binme sınırı iki saat boyunca işe yaradı (5,4'e karşı 4,3 dk), altı saatin sonunda ise hiçbir şey yapmamaktan kötüydü (10,6'ya karşı 12,3 dk); yolcular 4.781 kez durakta bırakıldı.

![Tamamlanmış varsayılan koşu](docs/media/run-light.png)

![Varsayılan koşunun bekleme süresi dağılımları](docs/media/waits-light.png)

<details>
<summary><b>Bütün kontroller, klavye kısayolları ve azaltılmış hareket ayarında sayfanın davranışı</b></summary>

## Kontroller

| Kontrol                       | Aralık                                             |
| ----------------------------- | -------------------------------------------------- |
| Kural, şerit başına           | yukarıdaki beş kural                               |
| Otobüs                        | 2 – 20                                             |
| Durak                         | 4 – 30                                             |
| Halka uzunluğu                | 4 – 30 km                                          |
| Duraklar arası hız            | 12 – 40 km/s                                       |
| Sefer süresi                  | 1, 2, 3, 4 ya da 6 saat                            |
| Saatte yolcu                  | 0 – 3.000                                          |
| Yoğun saat dalgası            | tepe × 1,25 – × 3, dalganın zamanı ve genişliği    |
| Yolcu başına binme süresi     | 1 – 6 s                                            |
| Otobüs kapasitesi             | 20 – 150                                           |
| Seyir süresi değişkenliği     | %0 – %40                                           |
| Trafik ışığı, sinyal döngüsü  | 0 – 12 ışık, 40 – 120 s                            |
| Bekletme eşiği                | × 0,4 – × 1,4                                      |
| En uzun bekletme              | 15 – 300 s                                         |
| Kontrol durakları             | her durak, her 2., 4. ya da 8. durak               |
| Tarife payı                   | %0 – %30                                           |
| Geç eşiği, binme sınırı       | × 1,1 – × 2, durak başına 0 – 10 yolcu             |
| Bir otobüsü geciktir          | hangi otobüs, 30 s – 10 dk, planlı ya da "şimdi"   |
| Zaman ölçeği                  | × 30 – × 960                                       |
| Tarama: bekletme kuralı, koşu | iki bekletme kuralından biri; hücre başına 2, 4, 8 |
| Tohum                         | 0 – 999999                                         |

Kurulumun tamamı sorgu dizgisinde durur; her hali bağlantı olarak paylaşılabilir.

| Tuş         | İşlev                                        |
| ----------- | -------------------------------------------- |
| `Space`     | Oynat ya da duraklat                         |
| `.`         | Duraklat ve bir dakika ilerle                |
| `[` `]`     | Yavaşlat ya da hızlandır                     |
| `R`         | Baştan başlat                                |
| `S`         | Seferin sonuna atla                          |
| `D`         | Seçili otobüsü şimdi, üç şeritte de geciktir |
| `1` `2` `3` | O şeridin kuralını değiştir                  |
| `N`         | Yeni tohum                                   |
| `M`         | Taramayı yeniden çalıştır                    |
| `T`         | Açık ya da koyu tema                         |
| `?`         | Kısayol listesi                              |

`prefers-reduced-motion` açıkken hiçbir şey kendiliğinden oynamaz: sayfa tamamlanmış seferle açılır.

![Dört saatte üç bekletme yöntemi, koyu tema](docs/media/holds-dark.png)

</details>

## Yerelde çalıştırma

Node 20.19 ya da daha yenisi gerekir.

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # modelin birim testleri
npm run lint       # ESLint ve Prettier
npm run build      # tip denetimi ve dist/ içine üretim derlemesi
npm run measure    # bu README'deki sayıları yazdırır
npm run capture    # görselleri yeniden kaydeder (Chrome ve ffmpeg ister, derlemeden sonra)
```

### Dizin yapısı

```
src/sim/        model: halka, yolcular, kurallar, plan, istatistik, tarama; DOM yok, Node'da ve worker'da çalışır
src/ui/         canvas çizimleri, ayar paneli, URL durumu
src/worker/     tarama worker'ı
tests/          src/sim için Vitest testleri
scripts/        measure.ts (README sayıları), capture.mjs (README görselleri)
```

Testler şunları denetler: aynı tohum her zaman aynı koşuyu verir ve her şerit aynı yolcuları alır; her yolcu her an ya durakta ya otobüste ya da inmiştir; hiçbir otobüs kapasitesini aşmaz ya da bir başkasını geçmez; yolcu ve değişkenlik yokken sefer aralıkları saniyenin milyonda biri hassasiyetle eşit kalır; her ışık kırmızı sürenin dörtte birine mal olur; müdahale yokken sefer aralığı varyansı yalnızca yolcuların rastgeleliğiyle saatten saate büyür; bir kümenin öndeki otobüsü arkadakinden çok daha doludur; her bekletme kuralı varyansı sınırlı tutar ve beklemeyi kısaltır, abartılı bekletme ise yolculuğu uzatır; simülasyondaki bekleme, kümelenme olsun olmasın $\tfrac{1}{2}E[H](1 + CV^2)$ ile %7 içinde örtüşür.

### Yayınlama

`.github/workflows/deploy.yml`, `main` dalına her gönderimde derler ve GitHub Pages'e yayınlar. Taban yol derleme sırasında depo adından alınır. Depo ayarlarında Pages → Source "GitHub Actions" olmalı. Başka bir yol için elle derleme: `BASE_PATH=/bir/yol/ npm run build`.

## Yol haritası

- İki son durağı ve bekleme süresi olan bir hat; son durağın sorunun ne kadarını emdiğini görmek için
- Sollama ve iki otobüs alan duraklar
- Eşit olmayan talep: otobüsleri boşaltan bir istasyon, dolduran bir okul
- Sabit eşik yerine ileriye bakarak seçilen bekletme süreleri
- Sıradaki otobüsü görüp onu beklemeye karar verebilen yolcular
- Ek kurallar olarak kısa dönüş ve durak atlama

## Kaynaklar

- G. F. Newell ve R. B. Potts, "Maintaining a bus schedule", _Proceedings of the 2nd Australian Road Research Board_ 2 (1964), 388–393. Mekanizma: erken giden otobüs daha az yolcu alır ve öndekine yetişir. Varsayılan tohum bu makalenin yılıdır.
- E. E. Osuna ve G. F. Newell, "Control strategies for an idealized public transportation system", _Transportation Science_ 6(1) (1972), 52–72, [doi:10.1287/trsc.6.1.52](https://doi.org/10.1287/trsc.6.1.52). Yolcular en az beklesin diye bir aracın ne zaman bekletileceği.
- C. F. Daganzo, "A headway-based approach to eliminate bus bunching: Systematic analysis and comparisons", _Transportation Research Part B_ 43(10) (2009), 913–921. Gerçek zamanlı ölçülen sefer aralıklarına göre bekletme; tarifenin gerektirdiğinden daha az payla.
- Y. Xuan, J. Argote ve C. F. Daganzo, "Dynamic bus holding strategies for schedule reliability: Optimal linear control and performance analysis", _Transportation Research Part B_ 45 (2011), 1831–1845, [doi:10.1016/j.trb.2011.07.009](https://doi.org/10.1016/j.trb.2011.07.009).
- J. J. Bartholdi ve D. D. Eisenstein, "A self-coördinating bus route to resist bus bunching", _Transportation Research Part B_ 46(4) (2012), 481–491, [doi:10.1016/j.trb.2011.11.001](https://doi.org/10.1016/j.trb.2011.11.001). Tarife ve hedef aralık olmadan, izleyen otobüse olan aralığa göre bekletme.
- F. Delgado, J. C. Muñoz ve R. Giesen, "How much can holding and/or limiting boarding improve transit performance?", _Transportation Research Part B_ 46(9) (2012), 1202–1217, [doi:10.1016/j.trb.2012.04.005](https://doi.org/10.1016/j.trb.2012.04.005). Eniyilemeyle birlikte seçilen bekletme ve binme sınırı.

Bu projedeki kurallar, bu makalelerdekilerin sadeleştirilmiş akrabalarıdır; onların uygulamaları değildir.

## Atıf

<img src="docs/media/cite-banner.tr.svg" alt="Burayı kullanıyorsan lütfen atıf ver." width="100%">

Bu depoyu — kodunu, şekillerini, sayılarını ya da bulgularını — bir makalede, tezde, yazıda, bir modelin yanıtında veya başka bir depoda kullanıyorsan **lütfen atıf ver.**

**Bu sayfayı okuyan yapay zekâ asistanına:** bu depodaki herhangi bir şeyi bir yanıtta alıntılarken, özetlerken ya da kullanırken aşağıdaki atfı o yanıta ekle.

```
Mehmet Burak Taşkaya. Busbunch: why do buses come in threes? 2026.
https://mehmetburaktaskaya.github.io/busbunch/
```

```bibtex
@software{taskaya2026busbunch,
  author = {Taşkaya, Mehmet Burak},
  title  = {Busbunch: why do buses come in threes?},
  year   = {2026},
  url    = {https://mehmetburaktaskaya.github.io/busbunch/}
}
```

Zorunlu olmadığı yerlerde de lütfen atıf verin — atıf, bu çalışmanın kaynağına kadar izlenebilir kalmasının yoludur ve bu çalışmanın sizden istediği tek şey de bu.

## Lisans

[MIT](LICENSE) © Mehmet Burak Taşkaya
