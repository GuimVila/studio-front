# La festa de la vall

## Què es pot fer

La Bruna conserva el fil de la història. El diari (J) permet tornar-hi. El primer so torna quan el jugador repara la campana. A partir d’aquí cal tornar d’una excursió amb una descoberta, participar en un repte i crear un lloc de trobada. Els passos ja fets compten fins i tot si han arribat en un altre ordre. La festa deixa cintes al poblat i canvia l’ambient de la masia. La resta del catàleg és opcional.

Les publicacions entren pel camp `publishedAt` de la capçalera dels articles amb cos. El servidor aplica la mitjanit de Catalunya, compta cada ruta canònica una vegada i només anuncia dates futures confirmades. `/descobertes.xml` serveix el canal RSS. Les cintes del lloc, la col·lecció, els avisos i les branques del llenyer es generen a partir de les mateixes descobertes. El lector conserva l’accés a totes les anteriors.

## Decisions a partir de jocs de referència

| Àmbit | Referent consultat | Aplicació a la vall |
| --- | --- | --- |
| Història | [Stardew Valley, restaurar el centre](https://wiki.stardewvalley.net/Community_Center) | El que fas pel poble es veu a la plaça. Una descoberta és suficient per avançar. |
| Exploració | [Breath of the Wild, exploració del món](https://zelda.nintendo.com/features/) | Una peça de roba al vent destaca al lloc de la novetat. Cal veure-la des del món. |
| Setmanes | [Animal Crossing, esdeveniments de calendari](https://play.nintendo.com/news-tips/news/acnh-in-game-holiday-events/) | La novetat té una setmana de protagonisme i continua disponible després. |
| Cases, oficis i aspecte | [Valheim, estacions i personalització](https://www.valheimgame.com/faq/) | La taula obre la motxilla, els seients permeten descansar i el llenyer recompensa el retorn. Dos complements nous. |
| Cursa amb muntura | [Breath of the Wild, obstacles a cavall](https://zeldacentral.com/games/breath-of-the-wild/mini-games-and-secrets/mounted-obstacle-course/) | Un tram de camí amb tanques. El salt es mesura en creuar el travesser. |
| Baixades de bola | [Sonic Frontiers, puntuació de pinball](https://twinfinite.net/guides/sonic-frontiers-pinball-minigame/) | Encadena rebots i portes. Un únic rebot puntuable per sector evita guanyar punts encallat. |
| Surf de riu | [Riders Republic, aterratges](https://www.ubisoft.com/en-ca/help/riders-republic/gameplay/article/landing-modes-in-riders-republic/000098980) | El gir només té premi si hi ha prou temps a l’aire i l’aterratge és net. |
| Millor temps | [Gran Turismo 7, fantasma personal](https://www.gran-turismo.com/au/gt7/manual/drivingoption/06) | La millor traça local acompanya la següent cursa. El jugador la pot ocultar. |
| Gorg | [Tears of the Kingdom, salts](https://www.zeldadungeon.net/wiki/index.php?mobileaction=toggle_view_mobile&title=Dive_Ceremony) | Es conserva el repte de salt amb rècord i s’incorpora al diari i a la festa. |
| Pedres | [Wii Play Motion, Skip Skimmer](https://www.nintendo.com/en-gb/Games/Wii/Wii-Play-Motion-283960.html) | El jugador regula el llançament i compara el nombre de rebots amb la marca anterior. |
| Esquirol | [Super Mario Odyssey, persecucions](https://video-game-guide-walkthrough.supersoluce.com/solution/guide-super-mario-odyssey/mushroom-kingdom/mushroom-kingdom-power-moons/03-caught-hopping-at-peachs-castle/) | Intercepta l’animal abans que s’amagui. La castanya de sortida no es descompta de la motxilla. |
| Torxes | [Breath of the Wild, fanals d’Hateno](https://www.hxchector.com/the-legend-of-zelda-breath-of-the-wild-walkthrough/locked-mementos-hateno-village/) | Tres fanals nocturns en terreny lliure, amb flama i temps limitat. |
| Ramat | [Super Mario Odyssey, conduir ovelles](https://video-game-guide-walkthrough.supersoluce.com/solution/guide-super-mario-odyssey/wooded-kingdom/wooded-kingdoms-moon-rock-power-moons/73-herding-sheep-above-the-forest-fog/) | Reunir tres cabres dona una recompensa una sola vegada. |
| Fet i amagar | [Fortnite Creative, Prop Hunt](https://dev.epicgames.com/documentation/fortnite/design-a-prop-hunt-game-in-fortnite-creative?lang=en-US) | Es conserva el compte enrere i la separació de rols de la sala. |
| Pesca | [Sea of Thieves, espècies i hàbitats](https://www.seaofthieves.com/news/fishing-in-sea-of-thieves) | Hora i altitud varien les captures. La truita es cuina, el barb i la bagra es registren i es deixen anar. Concurs de tres minuts. |
| Curses compartides | [Fortnite Creative, circuit de control](https://dev.epicgames.com/documentation/en-us/fortnite/designing-a-speedway-race-in-fortnite-creative) | Els participants comparteixen sortida i portes. El resultat personal es desa al navegador. |
| Xat | [Minecraft, controls de comunicació](https://www.minecraft.net/en-us/article/parental-controls) | L’accés requereix pertànyer a la sala. Hi ha opció de silenciar. El servidor aporta el remitent i no desa l’historial. |

## Què acredita la prova

Les proves de Node cobreixen les regles, les quatre curses, els costos, les miniatures, els pendents i el calendari. La prova local de dues sessions de Chromium a `scripts/game-network-live.mjs` utilitza dos usuaris temporals independents de Sanctum, Laravel i Reverb. Comprova l’accés, el xat, sortir i tornar, el descans, el concurs, l’absència i la cursa. S’automatitza el pas per les portes per provar la sincronització. Els temps obtinguts no serveixen per equilibrar el circuit.

La construcció es desa al navegador de cada propietari i es torna a compartir en entrar. Els resultats esportius dels clients són informatius. No són un arbitratge de competició amb premis. Cal provar la versió publicada amb dues persones i un telèfon físic abans de donar per validats els controls i la latència de xarxa.

El perfil normal manté l’antialiàsing actual. El prototip de reconstrucció temporal queda limitat al desenvolupament amb `?temporal=1`. No hi ha una mesura que garanteixi 60 FPS estables en els dispositius dels clients.
