<template>
  <div class="game" :class="{ 'game--calm': calm, 'game--touch': touch, 'game--skipping': skipCharge !== null || skipCount !== null, 'game--furnishing': arrangingFurniture || choosingFurniture || siteOverview }">
    <canvas
      ref="canvasEl"
      class="game__canvas"
      :class="{ 'game__canvas--preview': editor && created, 'game__canvas--place': placing }"
      aria-hidden="true"
      @pointerdown="onPointerDown"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @lostpointercapture="endPreviewDrag"
      @contextmenu.prevent
    />

    <div v-show="!editor" class="game__world-ui">
    <div v-if="speedLines > 0" class="game__speed" :style="{ opacity: speedLines * 0.55 }" aria-hidden="true" />

    <!-- minimap (the full map opens with M) -->
    <canvas ref="miniEl" v-show="!inside" class="game__minimap" width="200" height="200" aria-hidden="true" @click="mapOpen = true" />
    <div v-if="mapOpen" class="game__map" role="dialog" aria-modal="true" aria-labelledby="map-title" @click.self="mapOpen = false">
      <div class="game__map-box game__atlas">
        <header class="atlas-head">
          <h2 id="map-title">Montseny</h2>
          <div class="atlas-controls">
            <button type="button" aria-label="Allunya el mapa" :disabled="mapZoom <= MAP_ZOOM_MIN" @click="zoomMap(1/1.5)">−</button>
            <button type="button" aria-label="Apropa el mapa" :disabled="mapZoom >= MAP_ZOOM_MAX" @click="zoomMap(1.5)">+</button>
            <button type="button" @click="mapZoom = MAP_ZOOM_MIN; mapPan = null">Tot el mapa</button>
            <button type="button" @click="mapZoom = MAP_ZOOM_NEAR; mapPan = null">On soc</button>
          </div>
          <button type="button" class="game__close" aria-label="Tanca el mapa" @click="mapOpen = false">Tanca{{ hint(" · M") }}</button>
        </header>
        <div class="atlas-body">
          <div class="atlas-chart">
            <canvas ref="mapEl" width="880" height="680" aria-label="Mapa del Montseny orientat al nord. També pots triar els indrets a la llista."
              @wheel.prevent="zoomMap($event.deltaY < 0 ? 1.2 : 1 / 1.2)" @pointerdown="mapDragStart" @pointermove="mapDragMove"
              @pointerup="mapDragEnd" @pointercancel="mapDrag = null" @pointerleave="hovered = null" />
          </div>
          <aside class="atlas-side">
            <div class="atlas-progress"><span>Excursions</span><strong>{{ visited.size }} / {{ excursions.length }}</strong></div>
            <div class="atlas-stamps"><i v-for="e in excursions" :key="e.zone" :class="{ visited: visited.has(e.zone) }" /></div>
            <select v-if="points.length" aria-label="Explora els indrets" :value="selectedPoint?.id" @change="pickPoint(($event.target as HTMLSelectElement).value)">
              <optgroup v-for="kind in pointKinds" :key="kind" :label="kind">
                <option v-for="item in points.filter(p => p.kind === kind)" :key="item.id" :value="item.id">{{ item.title }}</option>
              </optgroup>
            </select>
            <article v-if="pointCard" class="atlas-card" aria-live="polite">
              <small>{{ pointCard.topic || pointCard.kind }} · {{ Math.round(Math.hypot(pointCard.x - player.x, pointCard.z - player.z)) }} m</small>
              <h3>{{ pointCard.title }}</h3>
              <p>{{ pointCard.detail }}</p>
              <p v-if="pointCard.trip" class="atlas-gain">{{ visited.has(pointCard.trip.zone) ? 'Recorregut completat' : 'En arribar guanyes ' + supplies(pointCard.trip) }}</p>
              <button type="button" class="game__btn game__btn--primary" @click="followPoint(pointCard)">Marca el destí</button>
              <button v-if="pointCard.place" type="button" class="game__btn" @click="destination = pointCard.place; goTo(); mapOpen = false">Ves-hi caminant</button>
            </article>
            <p v-if="points.length" class="atlas-hint">Toca un indret per fixar-ne la fitxa. Arrossega el mapa per explorar-lo.</p>
            <small>Relleu adaptat de l’<a href="https://www.icgc.cat/ca/Geoinformacio-i-mapes/Dades-i-productes/Elevacions/Elevacions-territorial/Models-delevacions" target="_blank" rel="noopener">ICGC</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a></small>
            <p class="atlas-key"><span>◆ Excursió</span><span>▲ Cim</span><span>▣ Estació</span></p>
          </aside>
        </div>
      </div>
    </div>

        <svg width="0" height="0" class="game__defs" aria-hidden="true">
          <symbol id="mat-branch" viewBox="0 0 24 24"><path d="M3 18 L20 6" stroke="#a7825b" stroke-width="3.2" stroke-linecap="round" /><path d="M11 12.5 L9 6.5" stroke="#a7825b" stroke-width="2" stroke-linecap="round" /><path d="M16 9 L19.5 12" stroke="#a7825b" stroke-width="1.8" stroke-linecap="round" /></symbol>
          <symbol id="mat-stone" viewBox="0 0 24 24"><path d="M4 16 C3 11 7 7 12 7 C17 7 21 10 20.5 15 C20 18.5 16 19 12 19 C8 19 4.6 18.6 4 16 Z" fill="#a8a196" /><path d="M8 10.5 C10 9.2 13 9 15 9.8" stroke="#d2ccc1" stroke-width="1.3" fill="none" stroke-linecap="round" /></symbol>
          <symbol id="mat-log" viewBox="0 0 24 24"><rect x="3" y="8" width="13" height="9" rx="1.5" fill="#7b5a3c" /><ellipse cx="16.5" cy="12.5" rx="4" ry="4.6" fill="#d9b98a" /><ellipse cx="16.5" cy="12.5" rx="2" ry="2.4" fill="none" stroke="#a9875c" stroke-width="1" /></symbol>
        </svg>
    <div class="game__context">
      <!-- character status -->
      <section class="game__status" aria-label="El teu personatge">
        <span class="sr-only" aria-live="polite">{{ currentWonder ? wonderTitle(currentWonder) : currentZone ? catLabel(currentZone) : '' }}</span>
        <p v-if="currentWonder" class="game__line game__region">{{ wonderTitle(currentWonder) }}</p>
        <p v-else-if="currentZone" class="game__line game__region">{{ catLabel(currentZone) }}</p>
        <div class="game__energy">
          <span id="health-label">Salut</span>
          <div class="game__bar" role="meter" aria-labelledby="health-label" :aria-valuenow="health" aria-valuemin="0" aria-valuemax="100">
            <span class="game__health" :style="{ width: health + '%' }" />
          </div>
          <span class="game__amount">{{ health }}</span>
        </div>
        <div class="game__energy">
          <span id="body-label">Energia</span>
          <div
            class="game__bar"
            role="meter"
            aria-labelledby="body-label"
            :aria-valuenow="Math.round(bodyEnergy)"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuetext="`${Math.round(bodyEnergy)} de 100${sleeping ? ', dormint' : ''}`"
          >
            <span :style="{ width: bodyEnergy + '%' }" class="body" :class="{ low: bodyEnergy < 20 }" />
          </div>
          <span class="game__amount">{{ Math.round(bodyEnergy) }}</span>
        </div>
        <div v-if="tripReward" class="game__plan-cost game__trip-reward">
          <button type="button" class="game__new-scarf" :aria-label="'Posa’t la bufanda · '+textiles[tripReward.zone].label" :aria-pressed="look.complement==='scarf' && look.weave===tripReward.zone" @click.stop="wearScarf(tripReward.zone,true)">
            <img :src="textiles[tripReward.zone].sample" alt="" width="44" height="22">
          </button>
          <svg v-if="tripReward.zone===windPattern" width="32" height="42" viewBox="0 0 32 42" role="img" aria-label="Estel desbloquejat al pal de festa">
            <title>Estel desbloquejat al pal de festa</title>
            <path d="M12 30Q12 36 22 36L29 41" fill="none" stroke="#f7bd66" stroke-width="1.5"/>
            <path d="M16 34L22 40L23 34L16 39Z" fill="#ec835c"/>
            <path d="M19 2L30 15L12 30L2 10Z" fill="#397f79" stroke="#ffe0a6" stroke-width="2"/>
            <path d="M19 2L30 15L16 12.5L12 30L2 10L16 12.5Z" fill="#ffca77"/>
          </svg>
          <button v-if="hatReward" type="button" class="game__new-scarf" :aria-label="'Posa’t el barret · ' + hatReward.label"
                  :aria-pressed="look.complement === 'hat' && look.hat === hatReward.id" @click="wearHat(hatReward.id, true)">
            <svg width="35" height="22" viewBox="0 0 42 26" :fill="hatReward.color" stroke="#fff1cd" stroke-width="1.3" aria-hidden="true">
              <path v-if="hatReward.id === 'wool'" d="M7 20Q7 6 21 3Q35 6 35 20ZM6 18h30v5H6z"/>
              <path v-else-if="hatReward.id === 'beret'" d="M6 17C-1 6 14 4 25 4Q45 7 34 19H8ZM8 18h26v4H8z"/>
              <path v-else d="M9 15Q10 3 21 3T33 15C46 18 42 23 21 23S-4 18 9 15ZM9 15Q21 19 33 15"/>
            </svg>
          </button>
          <template v-for="(n, i) of tripReward.kit" :key="i">
            <span v-if="n" class="game__mat" aria-hidden="true"><svg><use :href="'#mat-' + kitMaterials[i]" /></svg>+{{ n }}</span>
          </template>
        </div>
        <span class="sr-only" role="status">{{ tripReward ? tripReward.name + ' · ' + supplies(tripReward) + ' · Bufanda ' + textiles[tripReward.zone].label : '' }}</span>
        <p class="game__line">
          <template v-if="sleeping">Dormint…</template>
          <template v-else-if="dazed">{{ byGender("Estàs desorientat.", "Estàs desorientada.", "Has perdut l'orientació.") }}</template>
          <template v-else-if="!calm && health < 30">Poca salut. Menja o dorm en un llit o un refugi.</template>
          <template v-else-if="!calm && bodyEnergy < RUN_MINIMUM">{{ byGender("Estàs esgotat", "Estàs esgotada", "No et queden forces") }}. Atura’t un moment per recuperar forces.</template>
          <template v-else-if="!calm && bodyEnergy < 20">Poca energia. Descansa un moment o menja.</template>
          <template v-else-if="newThisWeek && !found.has(newThisWeek.id)">Novetat · Col·lecció</template>
          <template v-else-if="valley.festival">Festa a la vall</template>
        </p>
        <button v-if="!surfing && !rolling && !sleeping && !editor && !loading" class="game__run" type="button"
          :aria-pressed="runToggle" :class="{ 'is-active': runActive }" :disabled="!runAvailable || dazed"
          @click="runToggle = !runToggle">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="16" cy="4" r="2"/><path d="m5 10 4-3 5 1 3 4h4m-7-4-4 7 6 2-1 5m-5-7-3 4-5 1"/>
          </svg>
          {{ touch && runToggle ? "Caminar" : "Córrer" }} <kbd v-if="!touch">Shift</kbd>
        </button>
        <p v-if="companion && !mounted" class="game__line">{{ petsText }}</p>
      </section>

      <button v-if="showLetter" type="button" class="game__letter" @click="talkToBruna">
        <svg viewBox="0 0 32 32" width="31" height="31" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M5 23c7-5 0-16 11-17 11 1 4 12 11 17H5Zm8 3q3 5 6 0M16 3v3M9 19h14" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        <span><small>{{ valley.lantern ? 'La Bruna' : 'Una carta de la Bruna' }}</small>
          {{ valley.lantern ? (valley.festival ? "Festa a la vall" : "El teu poblat") : valley.repaired ? "Encén el fanal" : "La campana muda" }}
        </span>
        <kbd v-if="!touch">J</kbd>
      </button>
      <button v-if="guide && !editor && !storyOpen && !mapOpen" type="button" class="game__guide" @click="guide = null">
        {{ guide.node.title }} · {{ guideDistance }} m · Deixa de seguir
      </button>
      <!-- safe place: a small tab you open when you want, not a panel in your face -->
      <button v-if="safe && !safeOpen" type="button" class="game__placeTab" :aria-label="`Obre ${safe.heading}`" @click="safeOpen = true">
        <span class="game__placeTab-name">{{ safe.heading }}</span>
        <span class="game__placeTab-hint">{{ safe.place ? "Articles d'aquest lloc" : "Ets a recer" }}{{ hint(" · O") }}</span>
      </button>
    </div>

    <!-- tools: backpack, map and menu -->
    <nav class="game__tools" aria-label="Opcions del joc">
      <button v-if="!touch" type="button" class="game__tool" :aria-expanded="backpackOpen" :aria-controls="backpackOpen ? 'game-backpack' : undefined" @click="toggleBackpack">
        Motxilla <kbd>I</kbd>
      </button>
      <button type="button" class="game__tool game__animals" :aria-expanded="backpackOpen && animalPage" @click="toggleAnimals">Animals <kbd v-if="!touch">U</kbd></button>
      <button v-if="!touch" type="button" class="game__tool" :aria-expanded="buildOpen" :aria-controls="buildOpen ? 'game-build' : undefined" @click="placing ? cancelPlace() : (buildOpen = !buildOpen)">Construeix <kbd>B</kbd></button>
      <button v-if="!touch" type="button" class="game__tool" :aria-expanded="collectionOpen" :aria-controls="collectionOpen ? 'game-collection' : undefined" @click="collectionOpen = !collectionOpen">Col·lecció <kbd>L</kbd></button>
      <button v-if="!touch" type="button" class="game__tool" @click="mapOpen = true">Mapa <kbd>M</kbd></button>
      <button type="button" class="game__tool" :aria-expanded="menuOpen" aria-controls="game-menu" @click="menuOpen = !menuOpen">Menú</button>
      <div v-show="menuOpen" id="game-menu" class="game__window game__menu-box" @click="($event.target as HTMLElement).closest('button,a') && (menuOpen = false)">
        <div class="game__compact-tools">
          <button type="button" class="game__menu-row" @click="toggleBackpack"><span>Motxilla</span></button>
          <button type="button" class="game__menu-row" @click="placing ? cancelPlace() : (buildOpen = !buildOpen)"><span>Construeix</span></button>
          <button type="button" class="game__menu-row" @click="collectionOpen = true"><span>Col·lecció</span></button>
          <button type="button" class="game__menu-row" @click="mapOpen = true"><span>Mapa</span></button>
        </div>
        <button type="button" class="game__menu-row" @click="talkToBruna">La Bruna · El poblat</button>
        <label class="game__menu-row">Gràfics
          <select v-model="graphics" class="game__quality" @change="changeGraphics">
            <option value="auto">Automàtics</option>
            <option value="high">Alta qualitat</option>
            <option v-if="canPackHDR" value="compact">HDR compacte</option>
            <option v-if="temporalLab" value="temporal">Temporal · prova</option>
            <option value="lite">Rendiment</option>
          </select>
        </label>
        <button type="button" class="game__menu-row" :aria-pressed="!manualZoom" @click="manualZoom = !manualZoom">
          <span>Zoom automàtic</span><span class="game__value">{{ manualZoom ? "Desactivat" : "Activat" }}</span>
        </button>
        <button type="button" class="game__menu-row" :aria-pressed="sound" @click="toggleSound"><span>So</span><span class="game__value">{{ sound ? "Activat" : "Apagat" }}</span></button>
        <button type="button" class="game__menu-row" :aria-pressed="weatherOn" @click="toggleWeather"><span>El temps de casa teva</span><span class="game__value">{{ weatherOn ? weatherText || "Activat" : "Apagat" }}</span></button>
        <button type="button" class="game__menu-row" :aria-pressed="calm" @click="calm = !calm"><span>Mode calma</span><span class="game__value">{{ calm ? "Activat" : "Apagat" }}</span></button>
        <button type="button" class="game__menu-row" @click="friendsOpen = true"><span>Multijugador</span><span v-if="network.state.value === 'inside'" class="game__value">{{ friendList.length + 1 }} a la partida</span></button>
        <button type="button" class="game__menu-row" @click="openEditor"><span>Personatge</span></button>
        <button type="button" class="game__menu-row" @click="helpOpen = true"><span>Controls</span><kbd>H</kbd></button>
        <NuxtLink class="game__menu-row" :to="{ path: localePath('/resources'), query: { format: 'list' } }"><span>Veure-ho en llista</span></NuxtLink>
        <NuxtLink class="game__menu-row" :to="{ path: localePath('/resources'), query: { format: 'game' } }">Sortir del joc</NuxtLink>
      </div>
    </nav>

    <!-- touch controls: a stick for the left thumb, the moves for the right one; dragging the landscape turns the camera -->
    <template v-if="touch && !editor && !loading && !arrangingFurniture && !choosingFurniture && !siteOverview">
      <div
        class="game__stick"
        :class="{ 'is-held': stick.id !== null, 'is-running': runActive }"
        role="application"
        aria-label="Palanca per caminar. Activa Córrer per esprintar."
        @pointerdown.prevent="stickDown"
        @pointermove.prevent="stickMove"
        @pointerup.prevent="stickUp"
        @pointercancel="stickUp"
        @lostpointercapture="stickUp"
      >
        <span class="game__stick-knob" :style="{ transform: `translate(${stick.x * stick.travel}px, ${stick.y * stick.travel}px)` }" />
      </div>
      <div class="game__pads" aria-label="Moviments">
        <button v-if="fishView" type="button" class="game__pad game__pad--main" @pointerdown.prevent="fishKey(true)" @pointerup="fishKey(false)" @pointercancel="fishKey(false)" @pointerleave="fishKey(false)">Estira</button>
        <button v-else type="button" class="game__pad game__pad--main" @pointerdown.prevent="jumpRequested = true">Salta</button>
        <button type="button" class="game__pad" :aria-pressed="rolling" @pointerdown.prevent="touchRoll" @pointerup="touchRollEnd" @pointercancel="touchRollEnd" @pointerleave="touchRollEnd">Bola</button>
        <button type="button" class="game__pad" :aria-pressed="lampOn" @pointerdown.prevent="touchLamp">Llum</button>
        <button type="button" class="game__pad" @click="eat">Menja</button>
      </div>
    </template>

    <div v-if="friendsOpen" class="game__overlay" @click.self="friendsOpen = false">
      <section class="game__window game__friends" role="dialog" aria-modal="true" aria-labelledby="friends-title">
        <header class="game__window-head">
          <h2 id="friends-title">Multijugador</h2>
          <button type="button" class="game__close" @click="friendsOpen = false">Tanca <kbd>Esc</kbd></button>
        </header>

        <p v-if="!roomsAvailable" class="game__note">Les sales encara no estan disponibles. Pots continuar jugant en solitari. La partida es desa en aquest navegador.</p>
        <template v-else-if="!network.loggedIn()">
          <p class="game__note">Entra amb el teu compte per crear una sala o entrar-hi amb un codi. Els altres jugadors veuran el teu nom. La partida es desa en aquest navegador.</p>
          <div class="game__row">
            <NuxtLink class="game__btn game__btn--primary" :to="localePath('/login')">Entra</NuxtLink>
            <NuxtLink class="game__btn" :to="localePath('/register')">Crea un compte</NuxtLink>
          </div>
        </template>

        <template v-else-if="network.state.value === 'inside'">
          <p class="game__note">Comparteix el codi només amb les persones que vulguis convidar.</p>
          <p class="game__code" aria-label="Codi de la partida">{{ network.code.value }}</p>
          <h3>A la partida</h3>
          <ul class="game__pets">
            <li><span>{{ look.name || "Tu" }}</span><span class="game__value">Tu</span></li>
            <li v-for="a in friendList" :key="a.id"><span>{{ a.name }}</span><span class="game__value">{{ a.away ? "Absent" : a.state ? "Jugant" : "Entrant" }}</span></li>
          </ul>
          <h3>Jocs de la sala</h3>
          <p class="game__note">Fet i amagar: qui el comença para. Compta {{ HIDE_COUNT }} segons amb la pantalla tapada i després té {{ HIDE_TIME / 60 }} minuts per trobar els altres, que s'amaguen a menys de {{ HIDE_AREA }} m. Cursa tots alhora: a la porta de sortida de qualsevol cursa.</p>
          <div class="game__row"><button type="button" class="game__btn game__btn--primary" :disabled="!playingFriends.length" @click="startHide">Comença un fet i amagar</button></div>
          <div class="game__row"><button type="button" class="game__btn" @click="network.forget()">Surt de la partida</button></div>
        </template>

        <template v-else>
          <p v-if="network.state.value === 'error'" class="game__error" role="alert">{{ NETWORK_ERROR_TEXT[network.error.value] || NETWORK_ERROR_TEXT.no_server }}</p>
          <h3>Fes una partida nova</h3>
          <p class="game__note">Rebràs un codi per passar als teus amics.</p>
          <div class="game__row"><button type="button" class="game__btn game__btn--primary" :disabled="network.state.value === 'connecting'" @click="network.create()">Crea una partida</button></div>
          <h3>Entra a la d'un amic</h3>
          <form class="game__row" @submit.prevent="network.enter(typedCode)">
            <label class="game__field game__field--code">
              <span>Codi de la partida</span>
              <input v-model="typedCode" type="text" maxlength="6" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
            </label>
            <button type="submit" class="game__btn game__btn--primary" :disabled="network.state.value === 'connecting' || typedCode.trim().length < 6">Entra</button>
          </form>
        </template>
      </section>
    </div>

    <!-- building: what you can build here and what it costs -->
    <div v-if="buildOpen && choosingFurniture" id="game-build" class="game__overlay game__rearrange"
         role="dialog" aria-modal="true" aria-labelledby="room-title" @pointerdown.self="pickFurnitureAt">
      <button v-for="target in moveTargets" :key="target.site.id" type="button" class="game__move-target"
              :style="{left:target.left,top:target.top}" :aria-label="target.label" :title="target.label"
              @pointerdown="moveFurniture(target.site, $event)" @click="moveFurniture(target.site)">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"/>
        </svg>
      </button>
      <div class="game__window game__window-head">
        <h2 id="room-title">Quin moble vols moure?</h2>
        <button type="button" class="game__btn" @click="choosingFurniture = false">Torna</button>
      </div>
    </div>
    <div v-else-if="buildOpen" class="game__overlay game__overlay--side" @click.self="buildOpen = false">
      <section id="game-build" class="game__window game__build" role="dialog" aria-modal="true" aria-labelledby="build-title">
        <header class="game__window-head">
          <h2 id="build-title">Construeix</h2>
          <button type="button" class="game__close" @click="buildOpen = false">Tanca <kbd>B</kbd></button>
        </header>
        <div class="game__build-bar">
          <div class="game__tabs" role="tablist" aria-label="Què vols fer">
            <button type="button" role="tab" :aria-selected="buildTab === 'works'" @click="pickTab('works')">Obres</button>
            <button type="button" role="tab" :aria-selected="buildTab === 'field'" @click="pickTab('field')">Camps</button>
            <button type="button" role="tab" :aria-selected="buildTab === 'move'" @click="pickTab('move')">Moviment</button>
            <button type="button" role="tab" :aria-selected="buildTab === 'furniture'" @click="pickTab('furniture')">Mobles</button>
          </div>
          <p class="game__carry">Portes:
            <span v-for="m in (['branch', 'stone', 'log'] as const)" :key="m" class="game__mat" :title="MATERIAL_NAME[m][1]">
              <svg aria-hidden="true"><use :href="`#mat-${m}`" /></svg><span class="visually-hidden">{{ MATERIAL_NAME[m][1] }}:</span><b>{{ haveOf(m).value }}</b>
            </span>
          </p>
        </div>
        <button v-if="buildTab === 'furniture' && roomFurniture.length" type="button" class="game__btn game__move-room" @click="chooseFurniture">Mou els mobles</button>
        <FieldPlanner v-if="buildTab==='field'" ref="planner" :initial="replant?.field ?? draftField" :seed="granary.seed" :sun-seed="granary.sunSeed" :branches="branches" :replant="!!replant" @confirm="submitField"/>
        <ul v-else class="game__plans-grid" role="list">
          <li v-for="b in buildShown" :key="b.id">
            <button type="button" class="game__plan-card" :class="{ 'game__plan-card--locked': !!b.locked }" :aria-pressed="buildChosen?.id === b.id" @click="buildPick = b.id" @dblclick="!b.locked && startPlacing(b.id)">
              <span class="game__plan-pic"><img :src="previewUrl('plans/' + b.id)" alt="" width="288" height="216" decoding="async"></span>
              <span v-if="b.lockTag" class="game__plan-tag">{{ b.lockTag }}</span>
              <span class="game__plan-name">{{ b.name }}</span>
              <span class="game__plan-cost">
                <span v-for="c in b.mats" :key="c.m" class="game__mat" :class="{ 'game__mat--short': c.short }">
                  <svg aria-hidden="true"><use :href="`#mat-${c.m}`" /></svg><span class="visually-hidden">{{ MATERIAL_NAME[c.m][1] }}:</span>{{ c.n }}
                </span>
              </span>
            </button>
          </li>
        </ul>
        <div v-if="buildChosen && buildTab!=='field'" class="game__plan-detail">
          <div>
            <h3>{{ buildChosen.name }}</h3>
            <p>{{ buildChosen.what }}</p>
            <p v-if="buildChosen.locked" class="game__plan-lock">{{ buildChosen.locked }}</p>
            <p v-else-if="buildChosen.mats.some((c) => c.short)" class="game__plan-need">Et falten
              <template v-for="(c, i) in buildChosen.mats.filter((x) => x.short)" :key="c.m"><template v-if="i">, </template><b>{{ matText(c.m, c.short) }}</b></template>.
              Pots començar-la igualment: s'anirà fent a mesura que en portis.</p>
          </div>
          <button type="button" class="game__btn game__btn--primary" :disabled="!!buildChosen.locked" @click="startPlacing(buildChosen.id)">Tria el lloc <kbd>E</kbd></button>
        </div>
      </section>
    </div>

    <!-- backpack: everything you can carry, even what you don't have right now -->
    <div v-if="backpackOpen" class="game__overlay game__overlay--side" @click.self="backpackOpen = false">
      <section id="game-backpack" class="game__window game__backpack" role="dialog" aria-modal="true" aria-labelledby="backpack-title">
        <header class="game__window-head">
          <h2 id="backpack-title">{{ animalPage ? (penPage && canPen ? "Tancat" : "Animals") : "Motxilla" }}</h2>
          <button type="button" class="game__close" @click="backpackOpen = false">Tanca <kbd v-if="!touch">{{ animalPage ? "U" : "I" }}</kbd></button>
        </header>

        <div class="game__bag-tabs">
          <button type="button" :aria-pressed="!animalPage" @click="animalPage = false">Inventari</button>
          <button type="button" :aria-pressed="animalPage && !(penPage && canPen)" @click="animalPage = true; penPage = false">Companys · {{ pets.length }}</button>
          <button v-if="canPen" type="button" :aria-pressed="animalPage && penPage" @click="animalPage = penPage = true">Tancat</button>
        </div>
        <template v-if="!animalPage">
        <p v-if="bucketFull" class="game__line">Galleda plena · Per regar els bancals</p>
        <template v-if="granary.wheat || granary.carrot || granary.flax || granary.seed">
          <h3>Collita</h3>
          <p v-if="granary.wheat" class="game__note">Blat × {{ granary.wheat }} · {{ granary.oven ? "Amb 2 mesures fas fins a 3 pans al forn o 1 al foc." : "Amb 2 mesures pots fer pa al foc." }}</p>
          <p v-if="granary.carrot" class="game__note">Pastanagues × {{ granary.carrot }} · Acosta’t a un ramat per guiar-lo.</p>
          <p v-if="granary.seed || granary.flax" class="game__note">Lli × {{ granary.flax }} · {{ granary.linen ? "Bufanda de lli al vestidor." : "Amb 3 feixos pots teixir una bufanda al teler." }}</p>
        </template>
        <h3>Materials</h3>
        <ul class="game__slots">
          <li v-for="o in materials" :key="o.k">
            <button type="button" class="game__slot" :class="{ 'game__slot--empty': !o.n }" :aria-pressed="selected === o.k" @click="selected = o.k">
              <img :src="previewUrl('items/' + o.k)" decoding="async" alt="" width="64" height="64">
              <span class="game__slot-name">{{ o.name }}</span>
              <span class="game__quantity" :aria-label="`${o.n} ${o.name.toLowerCase()}`">{{ o.n }}</span>
            </button>
          </li>
        </ul>

        <h3>Menjar</h3>
        <p class="game__note">Salut {{ health }}/100 · Energia {{ Math.round(bodyEnergy) }}/100</p>
        <p class="game__note">Si t’atures, recuperes energia fins a {{ REST_LIMIT }}. Menjar et dona salut i energia. Dormir és opcional i t’omple les dues barres.</p>
        <ul class="game__slots">
          <li v-for="k in ALL_FOODS" :key="k">
            <button type="button" class="game__slot" :class="{ 'game__slot--empty': !pantry[k] }" :aria-pressed="selected === k" @click="selected = k">
              <img :src="previewUrl('items/' + k)" decoding="async" alt="" width="64" height="64">
              <span class="game__slot-name">{{ FOOD_NAME[k][1] }}</span>
              <span class="game__quantity">{{ pantry[k] }}</span>
            </button>
          </li>
        </ul>

        <div v-if="detail" class="game__detail" aria-live="polite">
          <img :src="previewUrl('items/' + detail.k)" decoding="async" alt="" width="88" height="88">
          <div>
            <p class="game__detail-name">{{ detail.name }} <span>{{ detail.n }}</span></p>
            <p v-for="(l, i) in detail.lines" :key="i" class="game__detail-line">{{ l }}</p>
            <div class="game__row">
              <button v-if="detail.edible" type="button" class="game__btn game__btn--primary" :disabled="!detail.n || full || sleeping || cooking" @click="eatOne(detail.k as Dish)">Menja</button>
              <button v-if="detail.giveable" type="button" class="game__btn" @click="feedAnimal(detail.k as Food)">{{ animalLabel(canFeed!.f) }} · Dona-li menjar</button>
              <button v-if="(detail.k === 'chestnut' || detail.k === 'trout') && canCook" type="button" class="game__btn" :disabled="cooking || !detail.n" @click="cook">Cuina al foc</button>
            </div>
          </div>
        </div>
        <p v-else class="game__note">Tria una casella per veure què és i què en pots fer.</p>

        </template>
        <template v-else-if="penPage && canPen">
          <p v-if="!companion && !penFriends.length && !canPen.goats" class="game__note">El tancat és buit. Crida un company o guia les cabres fins a dins.</p>
          <ul class="game__pets game__companions">
            <li v-if="companion" class="is-following">
              <div class="game__pet-heading">
                <strong>{{ animalLabel(companion) }}</strong><span>T’acompanya</span>
              </div>
              <button type="button" class="game__btn" @click="leaveCompanion">Deixa’l al tancat</button>
            </li>
            <li v-for="(m,i) in penFriends" :key="i">
              <div class="game__pet-heading">
                <strong>{{ animalLabel(m) }}</strong><span>{{ m.nickname ? speciesLabel(m) : "Al tancat" }}</span>
              </div>
              <small>Recollida doble de {{ specialty(m.a.species)?.label }}</small>
              <button type="button" class="game__btn game__btn--primary" @click="swapAtPen(m)">
                {{ companion ? "Deixa-hi " + animalLabel(companion) + " i surt amb " + animalLabel(m) : "Surt amb " + animalLabel(m) }}
              </button>
            </li>
            <li v-if="canPen.goats">
              <div class="game__pet-heading"><strong>Ramat</strong><span>{{ canPen.goats === 1 ? "1 cabra" : canPen.goats + " cabres" }}</span></div>
              <button type="button" class="game__btn" @click="releaseGoats">Deixa sortir el ramat</button>
            </li>
          </ul>
        </template>
        <p v-else-if="!pets.length" class="game__note">Acosta’t a un animal i ofereix-li el menjar que li agrada. Quan confiï en tu, es desarà aquí automàticament.</p>
        <template v-else>
          <p class="game__note">Els teus animals es desen sols. Crida’n un per sortir junts o desa’l perquè descansi.</p>
          <p v-if="inside || sleeping || feeding || surfing" class="game__note">Pots canviar de company a l’exterior, a peu o a cavall.</p>
          <ul class="game__pets game__companions">
            <li v-for="(m, i) in pets" :key="i" :class="{ 'is-following': m === companion }">
              <div class="game__pet-heading">
                <strong>{{ animalLabel(m) }}</strong>
                <span>{{ m.pen ? "Al tancat" : mounted && m === companion ? "En ruta" : m === companion ? "T’acompanya" : "Descansa" }}</span>
              </div>
              <small><template v-if="m.nickname">{{ speciesLabel(m) }} · </template>Recollida doble de {{ specialty(m.a.species)?.label }}{{ RIDEABLE.includes(m.a.species) ? " · Muntura" : "" }}</small>
              <form v-if="naming === m" class="game__pet-actions" @submit.prevent="saveName(m)" @keydown.stop @keyup.stop @keydown.esc.prevent="naming = null">
                <input :ref="el => (el as HTMLInputElement | null)?.focus()" v-model="nameDraft" :aria-label="'Nom · ' + speciesLabel(m)" maxlength="24" :placeholder="speciesLabel(m)" autocomplete="off" />
                <button class="game__btn" type="button" @click="naming = null">Cancel·la</button>
                <button class="game__btn game__btn--primary" type="submit">{{ m.nickname && !nameDraft.trim() ? "Treu el nom" : "Desa el nom" }}</button>
              </form>
              <div v-else class="game__pet-actions" role="group" :aria-label="animalLabel(m)">
                <button type="button" class="game__btn" @click="editName(m)">{{ m.nickname ? "Canvia el nom" : "Posa nom" }}</button>
                <button type="button" class="game__btn game__btn--primary" :disabled="!!inside || !!feeding || sleeping || surfing"
                  @click="chooseCompanion(m === companion ? null : m)">
                  {{ m === companion ? (mounted ? "Baixa i desa" : "Desa") : m.pen ? "Treu i crida" : mounted ? "Baixa i canvia" : companion ? "Canvia" : "Crida" }}
                </button>
              </div>
              <button v-if="m === companion && !mounted && naming !== m" type="button" class="game__btn game__track"
                :disabled="!!inside || !!feeding || sleeping || surfing" @click="requestTrail(m)">
                {{ trail ? "Fes que torni" : "Busca " + specialty(m.a.species)?.label }}
              </button>
            </li>
          </ul>
        </template>
      </section>
    </div>

    <!-- collection: the articles you have found, by topic -->
    <div v-if="collectionOpen" class="game__overlay game__overlay--side" @click.self="collectionOpen = false">
      <section id="game-collection" class="game__window game__backpack" role="dialog" aria-modal="true" aria-labelledby="collection-title">
        <header class="game__window-head">
          <h2 id="collection-title">Col·lecció</h2>
          <button type="button" class="game__close" @click="collectionOpen = false">Tanca <kbd>L</kbd></button>
        </header>
        <p v-if="indexStatus === 'pending'" class="game__note">Buscant novetats…</p>
        <div v-else-if="indexError || !findTotal" class="game__note">
          {{ indexError ? "No hem pogut carregar les descobertes." : "Encara no hi ha descobertes publicades." }}
          <button type="button" class="game__btn" @click="refreshIndex()">Torna-ho a provar</button>
        </div>
        <template v-else>
          <p class="game__note">Cada article deixa un objecte al paisatge. N’has trobat {{ foundCount }} de {{ findTotal }}. Explora al teu ritme, sempre hi seran.</p>
          <details class="game__topic">
            <summary>Calendari i avisos</summary>
            <p class="game__note">Els articles nous apareixen a la vall el dia que es publiquen, a mitjanit, hora de Catalunya.</p>
            <p v-if="index?.upcoming?.length" class="game__note">Pròximes publicacions · {{ index.upcoming.map(day=>day.split('-').reverse().join('/')).join(' · ') }}</p>
            <ol class="release-list"><li v-for="r in releases.slice(0,8)" :key="r.node.id">
              <time :datetime="r.date">{{ r.date.split('-').reverse().join('/') }}</time>
              <NuxtLink :to="articlePath(r.node)" @click="saveGame">{{ r.node.title }}</NuxtLink>
            </li></ol>
            <div class="game__row"><button class="game__btn" type="button" :aria-pressed="noticesOn" @click="noticesOn=!noticesOn;saveGame()">{{ noticesOn?'Silencia els avisos':'Activa els avisos' }}</button>
              <a class="game__btn" href="/descobertes.xml" target="_blank" rel="noopener">Subscriu-t’hi per RSS</a>
            </div>
          </details>
          <div v-if="latest" class="game__issue">
            <span class="game__kicker">{{ newThisWeek ? "Aquesta setmana" : "Última descoberta" }} · {{ catLabel(latest.categorySlug) }}</span>
            <strong>{{ latest.title }}</strong>
            <div class="game__row">
              <NuxtLink class="game__btn" :to="articlePath(latest)" @click="saveGame">Llegeix l’article</NuxtLink>
              <button v-if="!found.has(latest.id)" class="game__btn game__btn--primary" @click="trackFind(latest.id)">Marca al mapa</button>
            </div>
          </div>
        </template>
        <details v-for="c in collection" :key="c.zone" class="game__topic">
          <summary>
            <span class="game__topic-dot" :style="{ background: c.color }" />
            <span class="game__topic-name">{{ catLabel(c.zone) }}</span>
            <span class="game__value">{{ c.found.length }} de {{ c.total }}</span>
            <span class="game__bar"><span :style="{ width: (c.total ? (c.found.length / c.total) * 100 : 0) + '%', background: c.color }" /></span>
          </summary>
          <p v-if="!c.found.length" class="game__note">Encara no n'has trobat cap d'aquest tema.</p>
          <ul v-else class="game__levels">
            <li v-for="n in c.found" :key="n.id">
              <span class="game__level-title">{{ n.title }}</span>
              <span class="game__level-state">{{ n.module }}{{ completed.has(n.id) ? " · Après" : "" }}</span>
              <span class="game__row">
                <NuxtLink v-if="published.has(n.id)" class="game__btn game__btn--primary" :to="articlePath(n)" @click="saveGame">Llegeix l'article</NuxtLink>
                <button v-if="!completed.has(n.id)" type="button" class="game__btn" @click="learn(n.id)">Ja ho sé</button>
              </span>
            </li>
          </ul>
        </details>
      </section>
    </div>

    <!-- hide and seek -->
    <div v-if="hideView && hideView.counting" class="game__blind" role="status" aria-live="polite"><p>{{ hideView.counting }}</p><span>Comptes amb la pantalla tapada mentre s'amaguen.</span></div>
    <section v-if="hideView" class="game__hud game__race game__hide" aria-label="Fet i amagar">
      <p class="game__race-name">Fet i amagar · {{ hideView.role }}</p>
      <p class="game__race-gate">{{ hideView.line }}</p>
      <button type="button" class="game__btn" @click="finishHide('stop')">Atura el joc</button>
    </section>
    <!-- race clock -->
    <aside v-if="(roundLabel || courseStatus) && !dialogOpen" class="game__hud expedition" aria-live="off">
      <span>{{ roundLabel || courseStatus }}</span>
      <button type="button" class="game__btn" @click="leaveTrial">Plega</button>
    </aside>
    <section v-if="fishView" class="game__hud game__race game__fish" aria-label="Pesca">
      <template v-if="fishView.phase === 'wait'">
        <p class="game__race-name">Pescant</p>
        <p class="game__race-gate">Espera que el suro s'enfonsi.{{ hint(" P per recollir la canya.") }}</p>
      </template>
      <p v-else-if="fishView.phase === 'bite'" class="game__fish-bite" aria-live="assertive">{{ touch ? "Pica! Prem «Estira»!" : "Pica! Prem P!" }}</p>
      <template v-else-if="fishView.phase === 'fight'">
        <p class="game__race-name">{{ touch ? "Mantén «Estira» per recollir. Deixa anar quan el fil es tensi." : "Mantén P per recollir. Deixa anar quan el fil es tensi." }}</p>
        <div class="game__fish-bar" :class="{ 'game__fish-bar--danger': fishView.tension > 0.75 }"><span>Tensió del fil</span><i :style="{ width: Math.min(100, fishView.tension * 100) + '%' }" /></div>
        <div class="game__fish-bar game__fish-bar--near"><span>{{ fishKind }}</span><i :style="{ width: Math.max(0, 100 - fishView.distance * 100) + '%' }" /></div>
      </template>
      <p v-else class="game__fish-bite" aria-live="polite">
        {{ fishKind==='Barb'?'Un barb!':fishKind==='Bagra'?'Una bagra!':'Una truita!' }} · {{ fishCm }} cm
        <small v-if="fishRecord">Nou rècord!</small>
      </p>
    </section>
    <section v-if="raceView" class="game__hud game__race" aria-label="Cursa" aria-live="off">
      <p class="game__race-name">{{ raceView.name }}</p>
      <p class="game__race-time">{{ raceView.time }}</p>
      <p class="game__race-gate">{{ raceView.gate }}</p>
      <p v-if="raceView.best" class="game__race-best">{{ raceView.best }}</p>
    </section>

    <section v-if="skipCharge !== null || skipCount !== null" class="game__notice game__skip">
      <div class="game__skip-title"><strong>Saltirons</strong><small>Rècord {{ skipBest }}</small></div>
      <div class="game__skip-run" aria-hidden="true">
        <i v-for="i in maxSkips" :key="i" :class="{ reachable:i<=skipRoom, charged:i<=skipReady, hit:i<=(skipCount||0) }"/>
      </div>
      <template v-if="skipCharge !== null">
        <div class="game__skip-track" role="meter" aria-label="Força del llançament" aria-valuemin="0" aria-valuemax="100" :aria-valuenow="Math.round(skipCharge*100)">
          <i :style="{ left: sweetSpot*100+'%' }" />
          <b :style="{ left: skipCharge*100+'%' }" />
        </div>
        <span v-if="skipRoom<5">Gira la càmera per buscar més espai</span>
        <span v-else>{{ skipCharge >= sweetSpot ? "Deixa anar ara!" : "Deixa anar a la franja daurada" }}</span>
        <small v-if="skipRoom<5">{{ skipRoom===1 ? 'Hi cap 1 rebot' : skipRoom ? 'Hi caben ' + skipRoom + ' rebots' : 'Apunta a l’aigua' }} · Calen 5 per guanyar</small>
        <small v-else>{{ skipReady }} de {{ skipRoom }} rebots possibles · Premi a partir de 5</small>
      </template>
      <strong v-else>{{ skipCount }} {{ skipCount === 1 ? "rebot" : "rebots" }}</strong>
    </section>
    <!-- quick actions: they only show up when there is something to do -->
    <section v-if="!sawOpen && !sleeping && !cooking && !choosingFurniture && !fishView && (canBake || canLure || signalPrompt || millNear || canOven || canLift || canMix || waterAction || benefit || chaseNear || canSaw || canFlight || canRelay || canClimb || feeding || animalHint || canSkip || canPen || canFind || placing || siteNear || doneNear || racing || canRace || surfing || canSurf || canPick || canChop || canEnter || canSleep || canCook || canExit || canFeed || canMount || mounted || canStation || canTorch || canFish)" class="game__hud game__hud--actions" :class="{ 'game__hud--furnish': arrangingFurniture || siteOverview }" aria-label="Accions">
      <p v-if="buildLine" class="game__line" :aria-live="placing ? 'polite' : undefined">{{ hinted(buildLine) }}</p>
      <p v-else-if="waterAction" class="game__line">Aigua per a l’hort</p>
      <p v-else-if="feeding" class="game__line" role="status">{{ animalLabel(feeding) }} · Està menjant…</p>
      <p v-else-if="canFeed" class="game__line">{{ animalLabel(canFeed.f) }} · Ofereix-li menjar</p>
      <p v-else-if="canMount" class="game__line">{{ animalLabel(canMount) }} · Troba {{ specialty(canMount.a.species)?.label }}</p>
      <p v-else-if="animalHint || nearby" class="game__line">{{ animalHint || nearby }}</p>
      <template v-if="placing">
      <div class="game__row">
        <button v-if="canSuggestPlace" type="button" class="game__btn game__btn--primary" :disabled="findingPlot" @click="suggestPlace">{{ findingPlot ? "Buscant…" : "Busca un lloc lliure" + hint(" (E)") }}</button>
        <button v-else type="button" class="game__btn game__btn--primary" :disabled="!!placeWhy" @click="confirmPlace">Col·loca-ho aquí{{ hint(" (E)") }}</button>
        <template v-if="blueprintById[placing].bridge">
          <button type="button" class="game__btn" @click="slideBridge(-.5)">Riu amunt</button>
          <button type="button" class="game__btn" @click="slideBridge(.5)">Riu avall</button>
        </template>
        <button v-else-if="blueprintById[placing].attaches" type="button" class="game__btn" :disabled="!snapped" @click="changeWall(1)">Canvia de paret{{ hint(" (R)") }}</button>
        <template v-else>
          <button type="button" class="game__btn" @click="turnPlacing">Gira 90°{{ hint(" (R)") }}</button>
          <button v-if="touch && !blueprintById[placing].furniture" type="button" class="game__btn" @click="pushPlacing(0.5)">Més lluny</button>
          <button v-if="touch && !blueprintById[placing].furniture" type="button" class="game__btn" @click="pushPlacing(-0.5)">Més a prop</button>
        </template>
        <button v-if="!arrangingFurniture" type="button" class="game__btn" @click="viewSite(!siteOverview)">{{ siteOverview ? "Vista de prop" : "Vista aèria" }}</button>
        <button v-if="!blueprintById[placing].bridge && !blueprintById[placing].attaches" type="button" class="game__btn" :aria-pressed="snapOn" @click="toggleSnap">Encaix: {{ snapOn ? "sí" : "no" }}{{ hint(" (N)") }}</button>
        <button type="button" class="game__btn" @click="cancelPlace">Cancel·la{{ hint(" (B)") }}</button>
      </div>
      <p v-if="!touch" class="game__line game__line--keys">Fletxes per ajustar · {{ blueprintById[placing].bridge ? "Roda per seguir el riu" : blueprintById[placing].attaches ? "Arrossega al llarg de la paret" : "Roda per girar" }} {{ arrangingFurniture ? "" : "· Maj i arrossega per mirar" }} {{ snapped ? " · Encaixat" : "" }}</p>
      </template>
      <div v-else-if="siteNear" class="game__row">
        <button v-if="canCook" type="button" class="game__btn" @click="cook">{{ cookLabel }}</button>
        <button v-if="canSleep" type="button" class="game__btn" @click="sleep">{{ sleepToDawn ? "Dorm fins a l’alba" : "Dorm una estona" }}{{ hint(" (Z)") }}</button>
        <button
          type="button"
          class="game__btn game__btn--primary game__chop"
          @pointerdown="beginWork" @pointercancel="stopWork"
          @pointerup="working = false"
          @pointerleave="working = false"
          @keydown.enter.prevent="!$event.repeat && beginWork()"
          @keyup.enter="working = false"
        >
          <span class="game__chop-progress" :style="{ width: workProgress * 100 + '%' }" />
          <span class="game__chop-text">{{ siteNear?.field ? "Sembra" : "Construeix" }}{{ hint(" (E)") }}</span>
        </button>
        <button v-if="canFish && !working && !workProgress" type="button" class="game__btn" @click="castLine">{{ fishLabel }}</button>
        <button v-if="!siteNear.owner" type="button" class="game__btn" @click="moveSite(siteNear)">Mou l’obra</button>
        <button v-if="siteNear.built === 0 && !siteNear.owner" type="button" class="game__btn" @click="removeSite(siteNear)">Treu l'obra</button>
      </div>
      <div v-else-if="flagSite && choosingFlag" class="game__flags" @keydown.esc.stop.prevent="choosingFlag=false">
        <div class="game__flag-swatches" role="group" aria-label="Teixit de la bandera">
          <button v-for="pattern in wardrobe" :key="pattern.id" class="game__new-scarf" type="button"
            :aria-label="pattern.zone ? pattern.label : 'Ratlles'" :title="pattern.zone ? pattern.label : 'Ratlles'" :aria-pressed="flagSite.pattern===pattern.zone"
            @click="decorateFlag(pattern.zone,!!flagSite.kite)">
            <img :src="pattern.sample" alt="" width="40" height="22">
          </button>
        </div>
        <div class="game__row">
          <button v-if="visited.has(windPattern)" type="button" class="game__btn" @click="decorateFlag(flagSite.pattern||'',!flagSite.kite)">
            {{ flagSite.kite ? "Recull l’estel" : "Fes volar l’estel" }}
          </button>
          <button class="game__btn game__btn--primary" type="button" @click="choosingFlag=false">Fet</button>
        </div>
      </div>
      <div v-else class="game__row">
        <button v-if="flagSite" class="game__btn game__btn--primary" type="button" @click="choosingFlag=true">
          Tria la bandera
        </button>
        <button v-if="canEnter && !mounted" type="button" class="game__btn game__btn--primary" @click="useDoor">Entra{{ hint(" (E)") }}</button>
        <button v-else-if="canExit" type="button" class="game__btn game__btn--primary" @click="useDoor">Surt{{ hint(" (E)") }}</button>
        <button v-if="signalLabels[signalPrompt]" type="button" class="game__btn game__btn--primary" @click="useSignal">{{ signalLabels[signalPrompt] }}{{ hint(" (E)") }}</button>
        <button v-else-if="millNear" type="button" class="game__btn game__btn--primary" @click="viewOven">Veure el plànol del forn{{ hint(" (E)") }}</button>
        <button v-else-if="canOven" type="button" class="game__btn game__btn--primary game__oven"
          :class="{ 'game__oven--ready': golden(baking) }" :disabled="granary.wheat < 2 || (baking > 0 && baking < goldenFrom)" @click="useOven">
          {{ !baking ? "Enforna el pa" : baking < goldenFrom ? "Coent el pa…" : golden(baking) ? "Treu 3 pans!" : "Treu 2 pans" }}{{ hint(" (E)") }}
          <span v-if="baking" class="game__oven-track" aria-hidden="true">
            <span :style="{left: goldenFrom * 100 + '%', width: (goldenUntil - goldenFrom) * 100 + '%'}" />
            <i :style="{left: baking * 100 + '%'}" />
          </span>
        </button>
        <button v-else-if="canLift" type="button" class="game__btn game__btn--primary game__chop" :disabled="!!lifting" @click="useWinch">
          <span v-if="lifting" class="game__chop-progress" :style="{width: lifting*100+'%'}" />
          <span class="game__chop-text">{{ lifting ? 'Traient neu…' : (icePlan ? 'Veure el plànol de la gelera' : 'Acciona el torn') + hint(" (E)") }}</span>
        </button>
        <button v-else-if="canMix" type="button" class="game__btn game__btn--primary game__chop" :disabled="!!mixing || !canChurn(pantry)" @click="mixSorbet">
          <span v-if="mixing" class="game__chop-progress" :style="{width: mixing*100+'%'}" />
          <span class="game__chop-text">{{ mixing ? 'Fent el sorbet…' : 'Fes un sorbet' + (canChurn(pantry) ? hint(" (E)") : '') }}</span>
        </button>
        <button v-else-if="nearbyCrop === 'ripe' && !atDoor" type="button" class="game__btn game__btn--primary" @click="harvestBed()">{{ doneNear?.field ? "Cull el camp" : "Cull les maduixes" }}{{ hint(" (E)") }}</button>
        <button v-else-if="honeyReady && !atDoor" type="button" class="game__btn game__btn--primary" @click="collectHoney">{{ doublesHoney ? "Recull dos pots de mel" : "Recull la mel" }}{{ hint(" (E)") }}</button>
        <button v-else-if="waterAction" type="button" class="game__btn game__btn--primary" @click="useWater">
          {{ waterAction === "garden" ? "Rega l’hort" : waterAction === "well" ? "Treu aigua" : "Omple la galleda" }}{{ hint(" (E)") }}
        </button>
        <button v-else-if="canFeed" type="button" class="game__btn" :class="{ 'game__btn--primary': !atDoor }" @click="feedAnimal()">Ofereix {{ FOOD_NAME[canFeed.pantry][0].toLowerCase() }}{{ atDoor ? "" : hint(" (E)") }}</button>
        <button v-else-if="canPick" type="button" class="game__btn" :class="{ 'game__btn--primary': !atDoor }" @click="cull">{{ pickupLabel }}{{ atDoor ? "" : hint(" (E)") }}</button>
        <button v-else-if="canFind" type="button" class="game__btn" :class="{ 'game__btn--primary': !atDoor }" @click="takeFind">Agafa-ho{{ atDoor ? "" : hint(" (E)") }}</button>
        <button v-else-if="canStation && !atDoor" type="button" class="game__btn game__btn--primary" @click="waitForTrain">{{ hinted(trainStopped ? "Puja al tren i tria on vas (E)" : waitingForTrain ? "Esperant el tren…" : `Estació: ${canStation.name}. Espera el tren (E)`) }}</button>
        <button v-if="canCook" type="button" class="game__btn" :class="{ 'game__btn--primary': cookShortcut }" @click="cook">{{ cookLabel }}{{ cookShortcut ? hint(" (E)") : "" }}</button>
        <button v-if="canSleep" type="button" class="game__btn game__btn--primary" @click="sleep">{{ sleepToDawn ? "Dorm fins a l’alba" : "Dorm una estona" }}{{ hint(" (Z)") }}</button>
        <button
          v-if="canChop && !signalPrompt && !canLift && !millNear && !canOven && !canMix && !canSaw && !canPick && !canEnter && !canSleep && !canCook && !canFeed && !mounted"
          type="button"
          class="game__btn game__btn--primary game__chop"
          @pointerdown="chopping = true"
          @pointerup="chopping = false"
          @pointerleave="chopping = false"
          @keydown.enter.prevent="chopping = true"
          @keyup.enter="chopping = false"
        >
          <span class="game__chop-progress" :style="{ width: chopProgress * 100 + '%' }" />
          <span class="game__chop-text">Tala{{ hint(" (mantén E)") }}</span>
        </button>
        <button v-if="canRace && !canPick && !canStation" type="button" class="game__btn game__btn--primary" @click="armRace(canRace)">{{ canRace.name }}: prepara't{{ hint(" (E)") }}</button>
        <button v-if="canRace && !canPick && !canStation && playingFriends.length" type="button" class="game__btn" @click="callGroupRace(canRace)">Cursa amb amics, tots alhora</button>
        <button v-if="canBake && !canOven" type="button" class="game__btn" @click="bake">Fes pa · 2 de blat</button>
        <button v-if="canLure" type="button" class="game__btn" @click="lureHerd">Guia el ramat · 1 pastanaga</button>
        <button v-if="doneNear?.bp==='loom' && granary.flax>=3 && !granary.linen" type="button" class="game__btn" @click="weaveLinen">Teixeix una bufanda · 3 de lli</button>
        <button v-if="doneNear?.field && nearbyCrop==='ripe'" type="button" class="game__btn" @click="planHarvest(doneNear)">Canvia la sembra</button>
        <button v-if="canPen && !placing" type="button" class="game__btn" @click="usePen">Gestiona el tancat{{ hint(" (K)") }}</button>
        <button v-if="doneNear?.bp === 'shelf' && !placing" type="button" class="game__btn game__btn--primary" @click="collectionOpen = true">Obre la col·lecció{{ hint(" (L)") }}</button>
        <button v-if="doneNear && !placing" type="button" class="game__btn" @click="moveSite(doneNear)">Mou: {{ blueprintById[doneNear.bp].name.toLowerCase() }}</button>
        <button v-if="doneNear && !placing" type="button" class="game__btn" @click="undoSite(doneNear)">{{ undoAsk === doneNear.id ? "Segur? Desfés i recupera el material" : "Desfés" }}</button>
        <button v-if="racing" type="button" class="game__btn" @click="endRace()">Abandona la cursa</button>
        <button v-if="surfing" type="button" class="game__btn game__btn--primary" @click="stopSurf">Baixa de la taula{{ hint(" (V)") }}</button>
        <button v-else-if="canSurf" type="button" class="game__btn" @click="startSurf">Surfeja{{ hint(" (V)") }}</button>
        <button v-if="benefit" type="button" class="game__btn" @click="villageAction">{{ benefit.bp==='woodshed'?'Recull la llenya':benefit.bp==='table'?'Para taula':restingSeat?'Aixeca’t':'Seu i descansa' }}</button>
        <button v-if="chaseNear" type="button" class="game__btn" @click="runChase">Atrapa l’esquirol</button>
        <button v-if="canSaw" type="button" class="game__btn game__btn--primary" @click="startSaw">Serra el tauló{{ hint(" (E)") }}</button>
        <button v-if="canFlight" type="button" class="game__btn game__btn--primary" @click="startFlight">Segueix les cuques de llum{{ hint(" (E)") }}</button>
        <button v-if="canTint" type="button" class="game__btn" @click="changePane">{{ doneNear?.aqua ? "Posa-hi vidre ambre" : "Posa-hi vidre turquesa" }}</button>
        <button v-if="canRelay" type="button" class="game__btn" @click="startRelay">Encén els tres fanals</button>
        <button v-if="canTorch && !signalPrompt" type="button" class="game__btn" @click="lightTorch()">Encén una torxa{{ hint(" (X)") }}</button>
        <button v-if="canFish && !fishView && !competition" type="button" class="game__btn" @click="cupInvite ? joinCup() : startCup()">{{ cupInvite ? 'Uneix-te al concurs' : 'Concurs · 3 min' }}</button>
        <button v-if="canFish && !fishView" type="button" class="game__btn" @click="castLine">{{ fishLabel }}</button>
        <button v-if="canSkip" type="button" class="game__btn game__skip-button"
          @pointerdown.prevent="holdStone" @pointerup="releaseStone" @pointercancel="cancelSkip" @lostpointercapture="cancelSkip"
          @keydown.enter.prevent.stop="skipStart()" @keyup.enter.prevent.stop="skipRelease"
          @keydown.space.prevent.stop="skipStart()" @keyup.space.prevent.stop="skipRelease" @blur="cancelSkip">
          {{ freeStone ? "Saltirons de franc" : "Fes rebotar una pedra" }}{{ touch ? " · Mantén premut" : hint(" · Mantén T") }}
        </button>
        <button v-if="canClimb" type="button" class="game__btn game__btn--primary game__climb"
          @pointerdown.prevent="holdClimb" @lostpointercapture="climbHeld = false" @pointercancel="climbHeld = false">
          {{ !calm && bodyEnergy < 1 ? 'Reposa per grimpar' : 'Mantén per grimpar · energia' }}{{ hint(" (Y)") }}
        </button>
        <button v-if="mounted" type="button" class="game__btn" @click="mountOrDismount">Baixa{{ hint(" (R)") }}</button>
        <button v-else-if="canMount" type="button" class="game__btn game__btn--primary" @click="mountOrDismount">Munta{{ hint(" (R)") }}</button>
      </div>
    </section>

    <!-- controls: hidden until you ask for them -->
    <!-- where the train takes you -->
    <div v-if="choosingStation" class="game__overlay" @click.self="choosingStation = false">
      <section class="game__window game__stations" role="dialog" aria-modal="true" aria-labelledby="stations-title">
        <header class="game__window-head">
          <h2 id="stations-title">On vols anar?</h2>
          <button type="button" class="game__close" @click="choosingStation = false">Em quedo <kbd>Esc</kbd></button>
        </header>
        <p class="game__stations-note">El tren t'espera mentre tries.</p>
        <ol class="game__stations-list">
          <li v-for="(st, i) in stationChoices" :key="st.zone">
            <button type="button" class="game__menu-row" :class="{ 'is-picked': i === stationPick }" @mouseenter="stationPick = i" @click="pickStation(st)">
              <span>{{ st.name }}</span><span class="game__value">{{ Math.round(Math.hypot(st.x - player.x, st.z - player.z) / 10) * 10 }} m</span><kbd v-if="i < 9">{{ i + 1 }}</kbd>
            </button>
          </li>
        </ol>
      </section>
    </div>

    <div v-if="helpOpen" class="game__map" role="dialog" aria-modal="true" aria-labelledby="help-title" @click.self="helpOpen = false">
      <div class="game__map-box game__help-box">
        <h2 id="help-title">Controls</h2>
        <p class="game__note">Caminar no gasta energia. Córrer, saltar, nedar i talar gasten energia. Si s’acaba, encara pots caminar. Atura’t per recuperar-ne fins a {{ REST_LIMIT }}.</p>
        <p class="game__note">Els cops forts rodolant i les caigudes de la taula et treuen salut. Menjar recupera salut i energia, sobretot si cuines. Un llit o un refugi et restaura tots dos indicadors. A la nit també et permet avançar fins a l’alba.</p>
        <dl v-if="touch" class="game__controls">
          <dt>Palanca</dt><dd>Arrossega el dit a poc a poc per fer passes curtes. Prem «Córrer» per esprintar i «Caminar» per tornar al pas.</dd>
          <dt>Càmera</dt><dd>Et segueix quan camines. Arrossega el paisatge amb un altre dit per mirar al voltant.</dd>
          <dt>Pessigar</dt><dd>Apropar o allunyar la càmera</dd>
          <dt>Salta</dt><dd>Saltar. Un altre cop a l'aire, doble salt</dd>
          <dt>Bola</dt><dd>Fer la bola i rodolar; la palanca la dirigeix. Un altre cop, aixecar-se</dd>
          <dt>Llum</dt><dd>Encendre o apagar la llum de l'antena</dd>
          <dt>Menja</dt><dd>Menjar el que et recuperi més salut i energia</dd>
          <dt>Botó del centre</dt><dd>El que pots fer on ets: agafar un article, recollir, entrar, talar, pescar, surfejar, muntar…</dd>
          <dt>Minimapa</dt><dd>Obrir el mapa</dd>
        </dl>
        <dl v-else class="game__controls">
          <dt>WASD o fletxes</dt><dd>Caminar</dd>
          <dt>Majúscules</dt><dd>Mantén la tecla per córrer o activa «Córrer» amb un clic.</dd>
          <dt>Espai</dt><dd>Saltar. Torna’l a prémer a l’aire per fer el doble salt.</dd>
          <dt>C</dt><dd>Quiet: ajupir-se mentre la mantens. Caminant o corrent: fer la bola i rodolar; W A S D la dirigeixen, S frena i C un altre cop t'aixeca. Amb comandament, mantén RB</dd>
          <dt>E</dt><dd>Agafar un article, recollir, entrar, torrar castanyes, dormir, donar menjar a un animal; mantenint-la, talar</dd>
          <dt>G o clic dret</dt><dd>Llum de l'antena</dd>
          <dt>T</dt><dd>Llençar una pedra</dd>
          <dt>T davant de l’aigua</dt><dd>Mantén T, gira la càmera per alinear els anells i deixa anar a la franja daurada. Cinc rebots et donen pedres. Al costat de les fites de còdols pots practicar de franc.</dd>
          <dt>Saltar a l'aigua des d'un lloc alt</dt><dd>Compta els metres de caiguda i les voltes del segon salt</dd>
          <dt>Caminar cap a les cabres</dt><dd>S'aparten: així les portes fins a un tancat teu</dd>
          <dt>Z</dt><dd>Dormir a prop d’un llit o en un refugi</dd>
          <dt>F</dt><dd>Menjar el que et recuperi més salut i energia</dd>
          <dt>X</dt><dd>Al costat d'un foc, encendre una torxa amb una branca. Fa llum uns cinc minuts i la pluja forta l'apaga</dd>
          <dt>P</dt><dd>A la vora d'un riu, pescar (pots agafar la canya del cobert de la riba o fer-te’n una amb una branca). Quan el suro s'enfonsa, prem P; després mantén-la per recollir i deixa-la anar quan el fil es tensi massa</dd>
          <dt>I</dt><dd>Motxilla</dd>
          <dt>U</dt><dd>Desa, crida o canvia de company. Amb «Busca», segueix-lo fins al recurs i recull-lo amb E.</dd>
          <dt>Y</dt><dd>Mantén la tecla mentre avances a peu per grimpar. Gastes energia segons l’altura que guanyes.</dd>
          <dt>B</dt><dd>Construir: tria què, gira-ho amb la roda del ratolí, col·loca-ho amb E i, al costat de l’obra, prem E per posar una peça o mantén-la per continuar. Dins de casa teva, també mobles</dd>
          <dt>R</dt><dd>Muntar o baixar d'una mascota (senglar o cabirol)</dd>
          <dt>K</dt><dd>Al teu tancat pots deixar o intercanviar un company i fer sortir el ramat.</dd>
          <dt>Curses</dt><dd>A cada sortida (porta de fusta amb la tela vermella) prem E: el rellotge comença a la primera porta. Es desa el teu rècord i, si jugues amb amics, veus els seus temps</dd>
          <dt>V</dt><dd>A la vora d'un riu, surfejar-lo damunt d'una taula de surf: el corrent t'emporta, A i D t'aparten, W rema, S frena. Tornant-la a prémer, baixes</dd>
          <dt>Q (mantén-la)</dt><dd>Fixar la vista: mires endavant, S camina enrere i A i D de costat</dd>
          <dt>M</dt><dd>Mapa</dd>
          <dt>Arrossega</dt><dd>Gira la càmera amb el botó esquerre del ratolí.</dd>
          <dt>Roda</dt><dd>Apropar o allunyar la càmera</dd>
          <dt>J</dt><dd>Parla amb la Bruna i visita el diari del poblat</dd>
          <dt>O</dt><dd>En un lloc: obrir o tancar la llista dels articles que hi has trobat</dd>
          <dt>L</dt><dd>Col·lecció: els articles que has trobat, per temes</dd>
          <dt>H</dt><dd>Obrir o tancar aquesta ajuda</dd>
        </dl>
        <p v-if="!touch" class="game__help">El que costa cada obra i cada moble ho veus a la finestra de construir (B). També funciona amb comandament.</p>
        <button type="button" class="game__btn" @click="helpOpen = false">Tanca{{ hint(" (H)") }}</button>
      </div>
    </div>

    <aside v-if="safe && safeOpen" class="game__panel" aria-labelledby="safe-title">
      <button type="button" class="game__x" aria-label="Tanca" @click="safeOpen = false">×</button>
      <h2 id="safe-title">{{ safe.heading }}</h2>
      <p class="game__sub">{{ safe.sub }}</p>

      <template v-if="safe.place">
        <h3>Articles d'aquest lloc</h3>
        <p class="game__line"><template v-if="outAt(safe.place).length">D'aquest lloc n'has trobat {{ foundAt(safe.place).length }} de {{ outAt(safe.place).length }}.</template><template v-else>D'aquest lloc encara no n'ha sortit cap.</template> Els articles de {{ catLabel(safe.place.zone) }} són repartits pel seu territori: els primers a prop del poble, els avançats lluny.</p>
        <ul v-if="foundAt(safe.place).length" class="game__levels">
          <li v-for="n in foundAt(safe.place)" :key="n.id">
            <span class="game__level-title">{{ n.title }}</span>
            <span class="game__level-state">{{ completed.has(n.id) ? "Après" : "Trobat" }}</span>
            <span class="game__row">
              <NuxtLink v-if="published.has(n.id)" class="game__btn game__btn--primary" :to="articlePath(n)" @click="saveGame">Llegeix l'article</NuxtLink>
              <button v-if="!completed.has(n.id)" type="button" class="game__btn" @click="learn(n.id)">Ja ho sé</button>
            </span>
          </li>
        </ul>
      </template>
      <button type="button" class="game__btn" @click="leave">Surt a fora</button>
    </aside>

    </div>
    <!-- nothing is shown until it can move smoothly -->
    <div v-if="loading" class="game__loading" role="status">
      <template v-if="loadFailed">
        <p>No s’ha pogut carregar el joc.</p>
        <button type="button" class="game__btn game__btn--primary" @click="retryGame">Torna-ho a provar</button>
      </template>
      <template v-else>
        <p>Carregant el joc…</p>
        <span class="game__bar" role="progressbar" aria-label="Càrrega del joc" :aria-valuenow="loadProgress"><span :style="{ width: loadProgress + '%' }" /></span>
      </template>
      <NuxtLink :to="{ path: localePath('/resources'), query: { format: 'game' } }">Sortir</NuxtLink>
    </div>

    <RoomChat v-if="network.state.value==='inside' && !editor && !storyOpen && (chatOpen || !dialogOpen)"
      v-model="chatOpen" :lines="network.messages.value" :submit="network.sendChat" :me="network.me()" />
    <Sawmill v-if="sawOpen" ref="workshop" :touch="touch" :still="reduced || calm" :best="sawBest"
      @score="finishSaw" @close="sawOpen=false" @plan="seeBoardwalk" />
    <ValleyBell v-if="storyOpen" :stage="stage" :strides="strides" :ghost="showGhost"
      @toggle-ghost="showGhost=!showGhost;saveGame()" :valley="valley" :gathering="life.gathering" :article="bellArticle"
      @close="storyOpen = false" @defer="deferStory" @repair="repairBell" @delay="previewDelay"
      @choose="placeLantern" @build="villageBuild" @ring="ringBell" @save="saveGame" />

    <!-- character editor -->
    <div v-if="editor && !loadFailed" ref="editorPanel" class="game__editor" role="dialog" aria-modal="true" aria-labelledby="editor-title">
      <p class="game__kicker">Montseny · La vall del silenci</p>
      <h2 id="editor-title">{{ created ? "El teu personatge" : "Qui arriba a la vall?" }}</h2>
      <p v-if="!created" class="game__sub">
        Fa dies que la campana de la masia no sona. La Bruna t’hi espera.
      </p>
      <label class="game__field">
        <span>Nom</span>
        <input v-model="look.name" type="text" maxlength="20" autocomplete="off">
      </label>
      <fieldset v-for="o in OPTIONS" :key="o.key" class="game__option">
        <legend>{{ o.heading }}</legend>
        <label v-for="v in o.values" :key="v[0]" class="game__chip">
          <input :checked="look[o.key] === v[0]" type="radio" :name="o.key" :value="v[0]" @change="pick(o.key, v[0])">
          <span>{{ v[1] }}</span>
        </label>
      </fieldset>
      <fieldset v-if="availableHats.length > 1 && look.complement === 'hat'" class="game__option">
        <legend>Barrets</legend>
        <label v-for="h in availableHats" :key="h.id" class="game__chip">
          <input type="radio" name="hat" :checked="(look.hat || 'felt') === h.id" :value="h.id" @change="wearHat(h.id)">
          <span>{{ h.label }}</span>
        </label>
      </fieldset>
      <fieldset v-if="wardrobe.length>1 && look.complement !== 'hat'" class="game__option game__patterns">
        <legend>Bufandes <span v-if="look.complement==='scarf'">· {{ fabric(look.weave).label }}</span></legend>
        <label v-for="pattern in wardrobe" :key="pattern.id" class="game__swatch">
          <input type="radio" name="scarf" :checked="look.complement==='scarf' && (look.weave || '')===pattern.zone" :value="pattern.zone" :aria-label="pattern.label" @change="wearScarf(pattern.zone)">
          <img :src="pattern.sample" alt="" width="54" height="27">
        </label>
      </fieldset>
      <fieldset class="game__option">
        <legend>Gènere</legend>
        <label v-for="v in GENDERS" :key="v[1]" class="game__chip game__chip--shape">
          <input :checked="(look.sex || '') === v[0]" type="radio" name="sex" :value="v[0]" @change="pickGender(v[0])">
          <span><svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path :d="v[2]" fill="currentColor" fill-rule="evenodd" /></svg>{{ v[1] }}</span>
        </label>
        <p class="game__hint">Canvia la forma de la llum de l'antena i com et parla el joc. El cos és el mateix.</p>
      </fieldset>
      <fieldset class="game__option">
        <legend>Color</legend>
        <label v-for="(c, i) in COLORS" :key="c" class="game__color">
          <input v-model="look.color" type="radio" name="color" :value="c" :aria-label="COLOR_NAMES[i]" @change="rebuildCharacter">
          <span :style="{ background: c }" />
        </label>
      </fieldset>
      <div class="game__start">
        <button type="button" class="game__btn game__btn--primary" @click="closeEditor">{{ created ? "Fet" : "Comença en silenci" }}</button>
        <button v-if="!created" type="button" class="game__btn" @click="toggleSound(); closeEditor()">Amb so</button>
      </div>
    </div>

    <p class="sr-only" aria-live="polite">{{ notice }}</p>
    <!-- The place tab already gives the room name. Keep the announcement for screen readers. -->
    <p v-if="notice && skipCharge === null && skipCount === null && !editor && !menuOpen && !storyOpen && !announcingRoom" class="game__notice" :class="{ 'game__notice--low': raceView }" aria-hidden="true">{{ notice }}</p>
    <div class="game__whiteout" :style="{ opacity: white }" aria-hidden="true" />
    <div class="game__blackout" :style="{ opacity: black }" :aria-hidden="!blackText"><p v-if="blackText" role="status">{{ blackText }}</p></div>
    <div class="game__sleep" :style="{ opacity: sleeping && !together ? 0.92 : 0 }" aria-hidden="true"><span v-if="sleeping && !together">Zzz…</span></div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, triggerRef, watch } from "vue";
import * as THREE from "three";
import { fitPiece, strokeDuration, CONTACT } from "~/lib/game/craftMotion";
import { settlements } from "~/lib/game/settlements";
import { animalSpace, passingSpot } from "~/lib/game/animalSpace";
import { exploration } from "~/lib/game/exploration";
import previewVersions from "~/lib/game/previewVersions.json";
function previewUrl(key: string) {
  return "/game/previews/" + key + ".png?v=" + previewVersions[key as keyof typeof previewVersions];
}
import { specialty, restoreCompanions, petName, findTrail, type Trail } from "~/lib/game/companions";
import { fittingRoom } from "~/lib/game/fittingRoom";
import { earnedHats, hats, type Hat } from "~/lib/game/hats";
import Sawmill from "~/components/game/Sawmill.vue";
import { sawRecord } from "~/lib/game/sawCuts";
import { sawBench, bySawBench } from "~/lib/game/riverMill";
import { drapePath } from "~/lib/game/pathSurface";
import FieldPlanner from "~/components/FieldPlanner.vue";
import { batchField } from "~/lib/game/fieldBatch";
import { sunflowerPatch } from "~/lib/game/sunflowerPatch";
import { sunflowerSeeds } from "~/lib/game/sunflower";
import { apiary, approachComb, takeHoney, sunflowerAt, nearestSunflower } from "~/lib/game/apiary";
import { foragers, wildComb, honeyJar } from "~/lib/game/hiveModel";
import { FLIGHT_SECONDS, glowCircuit, inSwarm, nextSwarm, readFlight, flightTime, glowTrail } from "~/lib/game/fireflyFlight";
import { lightPost } from "~/lib/game/lantern";
import { siteReach, workExtent, amenityRange, closestAmenity } from "~/lib/game/siteReach";
import { fieldSurvey, readField, readGranary, produce, fieldHalf, fieldDistance, rowCost, type Field } from "~/lib/game/field";
import { loaf, seatField, paintField } from "~/lib/game/fieldModel";
import { linen, classic, textiles, fabric } from "~/lib/game/weaves";
import { excursions, supplies, arrive, explored, type Excursion } from "~/lib/game/excursions";
import { bakingSeconds, besideSheaves, collectBread, golden, goldenFrom, goldenUntil, learnOven } from "~/lib/game/oven";
import { ovenAnimation } from "~/lib/game/ovenModel";
import { canChurn, churn, sorbetCup } from "~/lib/game/icebox";
import { liftSeconds, snowWell } from "~/lib/game/snowWell";
import { camp, signalPosts } from "~/lib/game/charcoalCamp";
import { watchFire, bySignal, signalPlume, readSignals } from "~/lib/game/signalFire";
import { restWood, woodpile } from "~/lib/game/looseWood";
import { shelterLens } from "~/lib/game/rockShelter";
import { coast } from "~/lib/game/hydrography";
import { nearPlaneLift } from "~/lib/game/nearPlane";
import { clearTerrain, clearWalls, cliffLens } from "~/lib/game/surfaceGrid";
import { snowTracks } from "~/lib/game/snowTracks";
import { footRest, soleHeight, pawContact } from "~/lib/game/sole";
import { thumbAxes, touchHeading } from "~/lib/game/touchControls";
import { strideTime, skimWater, steerStep, turnTowards, crestSpeed, landingDamage, losesSupport, rollingSlope, climbStep, MOUNT_REACH, mountedStep, mountedTurn, steerMount, terrainStep, walkStep, traversable, spinSpeed, WALK_SPEED, RUN_SPEED, pace, wantsRun, chooseMeal, makeJump, meals, metersFull, restoreMeter, REST_LIMIT, RUN_MINIMUM, serving, stamina, takeOff } from "~/lib/game/movement";
import { dressStand, riverFish } from "~/lib/game/fishModel";
import { feedingPools, feedingSpecies } from "~/lib/game/feedingPools";
import { catches, catchAt, specimen, recordCatch, chapter, crossing, journalFrom, lineBonus, newJournal, roundMs, roundScore, trailScore, type Catch } from "~/lib/game/challenges";
import { lights, lightRoute, streamers } from "~/lib/game/trailLights";
import RoomChat from "~/components/game/RoomChat.vue";
import ValleyBell from "~/components/game/ValleyBell.vue";
import { makeFarmstead } from "~/lib/game/farmstead";
import { lightLantern, readValley, villageLife, type Lantern } from "~/lib/game/valley";
import { localizedResourceDocumentPath } from "~/utils/resourceLocales";
import { editorialDay, recentRelease } from "#shared/utils/valley";
import { useI18n, useLocalePath } from "#i18n";
import { resourceCategoryLabel } from "~/utils/resourceCategories";
import { PLACES, ZONES, placeById, useWorldData, type Place } from "~/composables/game/useWorldData";
import { COLORS, currentSeason, useCharacter, type Look } from "~/composables/game/useCharacter";
import { friendPresent, useGameNetwork } from "~/composables/game/useGameNetwork";
import { migrateLegacySave } from "~/lib/game/legacySave";
import { spatialIndex, type SpatialIndex } from "~/lib/game/spatial";
import { abovePlot } from "~/lib/game/trunkSection";
import { cleared, type Clearing } from "~/lib/game/plantPatches";
import { needsOutsideView, windowX, type OutsideLight } from "~/lib/game/roomView";
import { roomBed, libraryBooks, travelCover, BED_TOP, cabinHalf, homeContact, homeGround, supportedHome, underpinHome, entranceProfile, fitEntrance, treadHeight, stairArea } from "~/lib/game/homestead";
import { modelLibrary } from "~/lib/game/modelDetail";
import { SiteLights, installSiteLights } from "~/lib/game/siteLights";
import { fitRoom, boxesOverlap, doorwayMix, roomArm, suggestFurniture, entryBlocked, grabStructure, placementMarks, plotCandidates } from "~/lib/game/placement";
import { bridgeMarks, bridgeContact, bridgeDeck, bridgeFloor, fitBanks } from "~/lib/game/bridge";
import { BLUEPRINTS, blueprintById, buildStructure, roofCutaway, seatPiers, costOf, showPieces, shadePlan, MATERIAL_NAME, SURFACES, PORCH, RAMP, CHUTE, WATER_RAMP, waterRampTop, GATE_HALF, PEN_R, seatPen, seatShelterFire, SHELTER_FIRE, type BlueprintId, type Structure, type Material as BuildMaterial } from "~/lib/game/building";
import { animateRealistic as animateRealisticFn, groundLook, loadRealistic, realisticCrown, type Realistic } from "~/lib/game/realistic";
import { createFire, type Fire } from "~/lib/game/fire";
import { supportsCompactHDR } from "~/lib/game/sceneColor";
import { gamepadInput } from "~/lib/game/gamepadInput";
import { QUALITIES, createGovernor, mergeStatic, type Quality } from "~/lib/game/performance";
import { lightPlants, backlightPlants } from "~/lib/game/plantLight";
import { courses, setObstacleTest, buildGate, buildFlags, through, gateLine, clock, signed, MISS_PENALTY, type Course } from "~/lib/game/race";
import { feedingRun, riverPennant } from "~/lib/game/riverSigns";
import { makeFishingRack, rackPlot, besideRack, bankView, poolView } from "~/lib/game/fishingRack";
import { startFishing, stepFishing, strike, floatPosition, buildRod, haulSeconds, haulTrout, type FishingState, type Phase } from "~/lib/game/fishing";
import { berryWings } from "~/lib/game/berryWings";
import { turnWell, seatWell } from "~/lib/game/drawWell";
import { riverIris } from "~/lib/game/riverIris";
import { irrigate, shadeSoil, wateringArc } from "~/lib/game/irrigation";
import { cropStage, displayCrop, ripeningTime, seatGarden, RIPEN_MS, YIELD, type CropStage } from "~/lib/game/strawberries";
import { prepareFruitBushes, fruitBush, harvestBush, fruitDetail, looseStrawberry } from "~/lib/game/fruitBushes";
import { locate, fetchWeather, describe, buildPrecipitation, type Weather, type Place as HomePlace } from "~/lib/game/weather";
import { ShadowFootprint } from "~/lib/game/shadowFootprint";
import { geometryWarmup } from "~/lib/game/geometryWarmup";
import { shoulderView, slopeView, canopyView, crownCover, ForestCamera, riderFov, riderOffset, riderView, SADDLE_LENS, trunkLimit, UNDER_BRANCHES } from "~/lib/game/forestCamera";
import { ForestDepth } from "~/lib/game/forestDepth";
import { frameScenery, releaseInstanceBuffers, SUN_LAYER } from "~/lib/game/frameScenery";
import { flightPath } from "~/lib/game/wildlife";
import { animalGround } from "~/lib/game/animalGround";
import { landscapeRanges, type TerrainCover } from "~/lib/game/terrainView";
import { FarmOcclusion } from "~/lib/game/farmOcclusion";
import { farmViews } from "~/lib/game/farmViews";
import { dressRoom } from "~/lib/game/hearthRoom";
import { followLight, outdoorLight, setSunShadow } from "~/lib/game/outdoorLight";
import { daylight, buildStars, buildDome, paintDome, nightBounds, solarHourNow, type Daylight } from "~/lib/game/sky";
import { keep } from "~/lib/game/lookouts";
import { chestnut,makeChestnut } from "~/lib/game/chestnut";
import { cacheLocation, canOpenCache, makeCoffer } from "~/lib/game/coffer";
import { clothTime, flagPattern, paintCloth, windPattern } from "~/lib/game/festivalCloth";
import { makeKite } from "~/lib/game/kite";
import { rim, rimWind } from "~/lib/game/windTerrace";
import { buildWonders, mistAt, type Wonders } from "~/lib/game/wonders";
import { bankMarkers, practiceBank, displayRecord, seatFountain } from "~/lib/game/stoneFountain";
import { flyStone, release, shoreProbe, stonePlan, maxSkips, skipStep, skipPower, skipBudget, sweetSpot, reachableBank, lowBank, bucketReach } from "~/lib/game/shore";
import { nearestRiver, rideRiver, dismountVelocity, buildBoard, buildFish, obstacleSite, startSkid, skidAlong, type SurfHazard, buildObstacle, type Surf, type ObstacleKind } from "~/lib/game/surf";
import { lines, lineAt, vaultFloor, platformFloor, type Line } from "~/lib/game/railway";
import { stationModel, trainPosition } from "~/lib/game/stationModel";
import { woollyMesh } from "~/lib/game/wool";
import { snowElevation, winterSnow, atShelter, summits, lakeRadius, summitTrail, WONDERS, wonderAt, PLACE_SIZE, MARKERS, MASIA, MASIA_SOLIDS, HEARTH_FIRE, newtHome, waterSurfaceAt, POOLS, INTERIOR, INTERIOR_BED, WORLD, heightAt, surfaceHeight, footSurface, steepFace, woodedAt, riverSurfaceNear, buildInterior, worldPaths, caves, pathDistance, fruitBushSite, ridgeVerge, riverDistance, rivers, zoneOf, buildAnimal,  buildWorld, buildCharacter, buildShelter, lumpyGeometry, palette, CHOP_BITE, type Animal, type Species, type World, type Solid, type Character3D } from "~/lib/game/world3d";

definePageMeta({ layout: false });
useHead({ title: "Recursos: el joc", meta: [{ name: "robots", content: "noindex" }] });

const { t, locale } = useI18n();
const route = useRoute();
const localePath = useLocalePath();
const catLabel = (c: string) => resourceCategoryLabel(c, t);
const { completed, setCompleted } = useRoadmapProgress();
const { nodes, states, placeState, zonePlaying } = useWorldData(completed);
const { look, created, saveLook } = useCharacter();

const COLOR_NAMES = ["Taronja", "Blau", "Verd", "Rosa", "Lila", "Groc", "Vermell", "Turquesa"];
const STATE: Record<string, string> = { done: "Après", ready: "Ho pots aprendre", near: "Encara no", fog: "Encara no" };
const OPTIONS = [
  { key: "eyes", heading: "Ulls", values: [["round", "Rodons"], ["sleepy", "Mandrosos"], ["single", "Un de sol"]] },
  { key: "complement", heading: "Complement", values: [["scarf", "Bufanda"], ["backpack", "Motxilla"], ["hat", "Barret"], ["none", "Res"]] },
] as const;

/* ---------- published articles ---------- */
const { data: index, status: indexStatus, error: indexError, refresh: refreshIndex } =
  await useFetch("/api/game-articles", { key: "game-published", retry: 1 });
const byPath = new Map(nodes.map(n => [n.path, n]));
const releases = computed(() => (index.value?.articles ?? []).flatMap(({ path, date }) => {
  const node = byPath.get(path);
  return node ? [{ node, date }] : [];
}));
const published = computed(() => new Set(releases.value.map(r => r.node.id)));
const latest = computed(() => releases.value[0]?.node);
const newThisWeek = computed(() => {
  const top = releases.value[0];
  return top && index.value && recentRelease(top.date, index.value.day) ? top.node : null;
});
const articlePath = (node: typeof nodes[number]) => localePath(localizedResourceDocumentPath(node, locale.value));
const bellArticle = computed(() => {
  const node = nodes.find(n => n.id === "FT-01");
  return node && published.value.has(node.id) ? articlePath(node) : "";
});
let indexTimer: ReturnType<typeof setInterval> | undefined;
function checkCalendar() {
  if (!document.hidden && indexStatus.value !== "pending" && index.value?.day !== editorialDay(new Date())) void refreshIndex();
}

/* ---------- game state (in the browser) ---------- */
const KEY = "game-survival-v1";
const sound = ref(false);
const calm = ref(false);
const branches = ref(0);
const stones = ref(0);
const logs = ref(0);
const menuOpen = ref(false);
// the big map: how close it looks (screen points per metre) and where it is centred (null: on you)
const MAP_W = 880, MAP_H = 680, MAP_ZOOM_MIN = Math.min(MAP_W / WORLD.W, MAP_H / WORLD.D), MAP_ZOOM_NEAR = 0.72, MAP_ZOOM_MAX = 3;
const mapZoom = ref(1.25);
const mapPan = ref<[number, number] | null>(null);
function zoomMap(by: number) { mapZoom.value = Math.min(MAP_ZOOM_MAX, Math.max(MAP_ZOOM_MIN, mapZoom.value * by)); }
type MapPoint = { id:string; kind:string; title:string; detail:string; x:number; z:number; topic?:string; trip?:Excursion; place?:string; find?:string };
const chart = exploration(WORLD.W, WORLD.D);
const visited = ref(explored(null));
const kitMaterials = ["branch","stone","log"] as const;
const tripReward = shallowRef<Excursion | null>(null);
let rewardUntil = 0;
const availableHats = computed(() => earnedHats(visited.value));
const hatReward = computed(() => hats.find(h => h.zone === tripReward.value?.zone));
function wearHat(id: Hat, immediate = false) {
  if (!availableHats.value.some(h => h.id === id)) return;
  look.hat = id;
  look.complement = "hat";
  rebuildCharacter();
  if (immediate) saveLook();
}
const granary=reactive(readGranary());
const beeLore=ref(false);
const flightBest=ref(0);
const signals=ref(0), signalPrompt=ref<ReturnType<typeof signalAction>>("");
const icePlan=ref(false), canLift=ref(false), lifting=ref(0);
const millNear=ref(false), canOven=ref(false), baking=ref(0);
let batch: {site: Site; animate: ReturnType<typeof ovenAnimation>} | null = null;
const canMix=ref(false), mixing=ref(0);
let churning: Site | null = null;
const sawBest=ref(0);
const canSaw=ref(false), sawOpen=ref(false);
const workshop=ref<InstanceType<typeof Sawmill> | null>(null);
const wardrobe = computed(()=>[
  ...(granary.linen ? [{zone:linen.id, ...linen}] : []),
  {zone:"", ...classic},
  ...excursions.filter(t=>visited.value.has(t.zone)).map(t=>({zone:t.zone,...textiles[t.zone]})),
]);
function wearScarf(zone:string, immediate=false) {
  const pattern=wardrobe.value.find(option=>option.zone===zone);
  if (!pattern) return;
  if (zone) look.weave=zone;
  else delete look.weave;
  look.complement="scarf";
  if (character?.changeScarf) character.changeScarf(look.weave);
  else rebuildCharacter();
  if (immediate) saveLook();
}
const points = shallowRef<MapPoint[]>([]);
const pointKinds = computed(() => [...new Set(points.value.map(p=>p.kind))]);
const selectedPoint = shallowRef<MapPoint|null>(null);
const hovered = shallowRef<MapPoint|null>(null);
const pointCard = computed(()=>hovered.value || selectedPoint.value);
const hits: { x:number; y:number; w:number; h:number; point:MapPoint }[] = [];
function preparePoints() {
  const list: MapPoint[] = excursions.map(trip=>({ id:trip.zone, kind:"Excursions", title:trip.name, detail:trip.story, topic:catLabel(trip.zone), x:trip.x, z:trip.z, trip }));
  const issue = newThisWeek.value;
  const find = finds?.all.find(f=>f.id===issue?.id && !found.value.has(f.id));
  if (find) list.unshift({id:find.id,find:find.id,kind:"Aquesta setmana",title:find.node.title,x:find.x,z:find.z,detail:"Recull l’article nou i desa’l a la col·lecció."});
  list.push({id:"spring",kind:"Aigua",title:"Capçalera del riu",x:-267,z:-216,detail:"Ressegueix el riu fins a la vall. Quan la llera s’eixampli, hi podràs fer surf."});
  list.push({id:"falls",kind:"Aigua",title:"El salt d’aigua",x:-478,z:252,detail:"El sender que surt del gorg pel nord puja al mirador de Disseny de so."});
  for (const c of courses()) list.push({id:"race-"+c.id,kind:"Curses",title:c.name,x:c.gates[0]!.x,z:c.gates[0]!.z,detail:c.hint+" Passa per les portes i millora el temps."});
  for (const st of stations) list.push({id:"rail-"+st.zone,kind:"Estacions",title:"Estació "+st.name,x:st.x,z:st.z,detail:"Espera el tren a l’andana i tria on baixar per escurçar el trajecte."});
  for (const l of openDestinations.value) list.push({id:l.id,place:l.id,kind:"Poblats",x:l.pos[0],z:l.pos[1],title:l.name,topic:catLabel(l.zone),detail:placeState.value[l.id]==="complete" ? "Bloc complet. Torna-hi per repassar el que has après." : "Entra al poblat i consulta els articles d’aquest bloc."});
  for (const [i,c] of caves().entries()) list.push({id:"cave"+i,kind:"Coves",title:"Cova "+(i+1),x:c.x,z:c.z,detail:"Busca la boca de la cova al vessant de la muntanya."});
  for (const [i,[x,z]] of shelters.value.entries()) list.push({id:"shelter"+i,kind:"Refugis",title:"Refugi "+(i+1),x,z,detail:"Un lloc per recuperar forces i passar la nit."});
  for (const [i, {anchor, group}] of villagesBuilt.value.entries()) {
    const {id, x, z} = anchor;
    const title = "El meu poblat" + (villagesBuilt.value.length > 1 ? " " + (i + 1) : "");
    const detail = group.length === 1 ? blueprintById[anchor.bp].name : group.length + " construccions";
    list.unshift({ id:"home-" + id, kind:"Poblat propi", title, x, z, detail });
  }
  chart.visit(player.x, player.z);
  points.value = list.filter(p => p.kind === "Poblat propi" || chart.seen(p.x, p.z) || p.id === guide.value?.id);
  hovered.value=null;
  const known = points.value;
  selectedPoint.value = known.find(p => p.id === guide.value?.id) ||
    known.find(p => p.find || (p.trip && !visited.value.has(p.trip.zone))) || known[0] || null;
}
function pickPoint(id:string) {
  const p = points.value.find(p=>p.id===id);
  if (!p) return;
  hovered.value=null;
  selectedPoint.value=p;
  mapPan.value=[p.x,p.z];
  if (!p.trip) mapZoom.value=Math.max(mapZoom.value,1.3);
}
function followPoint(p:MapPoint) {
  guide.value = {id:p.id, x:p.x, z:p.z, node:{title:p.title}, waypoint:!p.find};
  guideDistance.value = Math.round(Math.hypot(p.x-player.x,p.z-player.z));
  player.goal = null; mapOpen.value=false;
  say("Segueix el rombe del minimapa fins a "+p.title+".");
}
function pointAt(e:PointerEvent) {
  const box=mapEl.value!.getBoundingClientRect();
  const x=(e.clientX-box.left)*MAP_W/box.width, y=(e.clientY-box.top)*MAP_H/box.height;
  let best:MapPoint|null=null, dist=Infinity;
  for (const p of hits) {
    if (Math.abs(x-p.x)>p.w || Math.abs(y-p.y)>p.h) continue;
    const d=Math.hypot(x-p.x,y-p.y);
    if (d<dist) { best=p.point; dist=d; }
  }
  return best;
}
let mapDrag: { x:number; y:number; from:[number,number]; moved:boolean } | null = null;
function mapDragStart(e:PointerEvent) {
  mapDrag = { x:e.clientX, y:e.clientY, from:mapCentre(), moved:false };
  (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
}
function mapCentre():[number,number] {
  const [x,z]=mapPan.value || [player.x,player.z], f=mapZoom.value;
  const hx=Math.max(0,WORLD.W/2-MAP_W/f/2), hz=Math.max(0,WORLD.D/2-MAP_H/f/2);
  return [Math.max(-hx,Math.min(hx,x)),Math.max(-hz,Math.min(hz,z))];
}
function mapDragMove(e:PointerEvent) {
  if (!mapEl.value) return;
  if (!mapDrag) {
    hovered.value=pointAt(e);
    mapEl.value.style.cursor=hovered.value?"pointer":"grab";
    return;
  }
  if (!mapDrag.moved && Math.hypot(e.clientX-mapDrag.x,e.clientY-mapDrag.y)<5) return;
  mapDrag.moved=true;
  hovered.value=null;
  const k=MAP_W/mapEl.value.getBoundingClientRect().width/mapZoom.value;
  mapPan.value=[mapDrag.from[0]-(e.clientX-mapDrag.x)*k,mapDrag.from[1]-(e.clientY-mapDrag.y)*k];
}
function mapDragEnd(e:PointerEvent) {
  if (mapDrag && !mapDrag.moved) {
    const p = pointAt(e);
    if (p) selectedPoint.value=p;
    else if (mapZoom.value===MAP_ZOOM_MIN) {
      const box=mapEl.value!.getBoundingClientRect();
      mapPan.value=[((e.clientX-box.left)/box.width-.5)*MAP_W/mapZoom.value,((e.clientY-box.top)/box.height-.5)*MAP_H/mapZoom.value];
      zoomMap(2);
    }
  }
  mapDrag=null;
}
const backpackOpen = ref(false);
const animalPage = ref(false);
const penPage = ref(false);
watch([backpackOpen, animalPage], () => {
  if (!backpackOpen.value || !animalPage.value) penPage.value = false;
});
function toggleAnimals() {
  backpackOpen.value = !(backpackOpen.value && animalPage.value);
  animalPage.value = true;
  menuOpen.value = mapOpen.value = collectionOpen.value = buildOpen.value = false;
  if (backpackOpen.value) releaseKeys();
}
// articles found in the world (see lib/game/finds.ts)
const collectionOpen = ref(false);
const found = ref(new Set<string>());
const canFind = shallowRef<null | import("~/lib/game/finds").Find>(null);
let finds: import("~/lib/game/finds").Finds | null = null;
const findTotal = computed(() => published.value.size);
const guide = shallowRef<{ id:string; node:{title:string}; x:number; z:number; waypoint?:boolean } | null>(null);
const guideDistance = ref(0);
let createFinds: typeof import("~/lib/game/finds").createFinds | undefined;
function placeArticles() {
  if (!createFinds || !renderer) return;
  if (finds) { scene.remove(finds.group); finds.dispose(); }
  canFind.value = null;
  finds = createFinds({ has: (id) => found.value.has(id) }, fixedSolids, (id) => published.value.has(id));
  scene.add(finds.group);
  markIssue();
  if (guide.value && !guide.value.waypoint && !published.value.has(guide.value.id)) guide.value = null;
}
watch(() => [...published.value].sort().join(","), placeArticles);
function trackFind(id: string) {
  const target = finds?.all.find(item => item.id === id);
  if (!target || found.value.has(id)) return;
  guide.value = target;
  guideDistance.value = Math.round(Math.hypot(player.x - target.x, player.z - target.z));
  collectionOpen.value = false;
  mapZoom.value = MAP_ZOOM_MIN;
  mapPan.value = null;
  mapOpen.value = true;
}
// only what is published counts: the syllabus is far longer than what is written
const outNodes = computed(() => nodes.filter((n) => published.value.has(n.id)));
const foundCount = computed(() => outNodes.value.filter((n) => found.value.has(n.id)).length);
const collection = computed(() => ZONES.map((z) => ({ zone: z.slug, color: z.color, total: outNodes.value.filter((n) => n.categorySlug === z.slug).length, found: outNodes.value.filter((n) => n.categorySlug === z.slug && found.value.has(n.id)) })).filter((c) => c.total));
const outAt = (place: Place) => place.levels.filter((n) => published.value.has(n.id));
const foundAt = (place: Place) => outAt(place).filter((n) => found.value.has(n.id));
const FIND_REWARD = { branch: 2, stone: 2, log: 1 };
function takeFind() {
  const f = canFind.value;
  if (!f || found.value.has(f.id)) return;
  found.value = new Set(found.value).add(f.id);
  finds?.take(f.id);
  if(!journal.issues.includes(f.id))journal.issues.push(f.id);
  markIssue();
  if (guide.value?.id === f.id) guide.value = null;
  canFind.value = null;
  branches.value += FIND_REWARD.branch; stones.value += FIND_REWARD.stone; logs.value += FIND_REWARD.log;
  crouchKey = 0.45;
  say(`Has trobat «${f.node.title}». És a la col·lecció${touch.value ? "" : " (L)"}. +${FIND_REWARD.branch} branques, +${FIND_REWARD.stone} pedres, +${FIND_REWARD.log} tronc.`);
  void bellSound();
  saveGame();
}
type Item = "branch" | "stone" | "trunk" | Dish;
const selected = ref<Item | null>(null);
function toggleBackpack() {
  backpackOpen.value = !backpackOpen.value || animalPage.value;
  animalPage.value = false;
  if (backpackOpen.value) menuOpen.value = false;
}
const bodyEnergy = ref(100);
const health = ref(100);
const full = computed(() => metersFull(bodyEnergy.value, health.value));
let lastImpact = -Infinity;
function takeHit(points: number) {
  if (calm.value || fainting || sleeping.value || time - lastImpact < 2.5) return 0;
  lastImpact = time;
  const lost = Math.min(points, health.value);
  health.value -= lost;
  if (health.value > 0) saveGame();
  return lost;
}
const sleeping = ref(false);
const together = ref(false); // asleep in a bed a friend is asleep in: the screen stays clear, to see the two of you
const chopped = new Map<string, number>(); // chopped tree → when; they grow back after three days
const shelters = ref<[number, number][]>([]);
const dazedUntil = ref(0);
const tNow = ref(Date.now());
const dazed = computed(() => tNow.value < dazedUntil.value);
const notice = ref("");
// ---------- touch ----------
const touch = ref(false); // set on mount: no mouse, so on-screen controls and no key hints
const hint = (s: string) => (touch.value ? "" : s);
const hinted = (s: string) => (touch.value ? s.replace(/ \((mantén )?[A-Z]\)/g, "").replace(/mantén E( al costat)?/g, "mantén premut «Construeix»") : s);
const runToggle = ref(false);
const runActive = ref(false);
const runAvailable = computed(() => calm.value || bodyEnergy.value >= RUN_MINIMUM);
const stick = reactive({ id: null as number | null, x: 0, y: 0, travel: 0 });
const touchView = touchHeading();
let thumbX = 0, thumbY = 0, thumbRadius = 0;
function stickDown(e: PointerEvent) {
  if (stick.id !== null) return;
  const pad = e.currentTarget as HTMLElement;
  pad.setPointerCapture(e.pointerId);
  // Measure once per gesture. Moving the knob only changes its transform.
  thumbX = e.clientX;
  thumbY = e.clientY;
  thumbRadius = Math.max(40, pad.clientWidth * .44);
  stick.travel = (pad.clientWidth - pad.firstElementChild!.clientWidth) * .5;
  stick.id = e.pointerId;
  player.goal = null;
}
function stickMove(e: PointerEvent) {
  if (e.pointerId !== stick.id) return;
  thumbAxes(stick, e.clientX - thumbX, e.clientY - thumbY, thumbRadius);
  if (!stick.x && !stick.y) touchView.reset();
}
function stickUp(e?: PointerEvent) {
  if (e && e.pointerId !== stick.id) return;
  stick.id = null;
  stick.x = stick.y = 0;
  touchView.reset();
}
function touchRoll() { if (roll) stopRoll(); else if (Math.hypot(stick.x, stick.y) > 0.2) startRoll(); else { chargeHeld = true; startCharge(); } }
function touchRollEnd() { chargeHeld = false; }
const lampOn = ref(false);
function touchLamp() { lampOn.value = !lampOn.value; lightOn = lampOn.value; }
function turnPlacing() {
  if (placing.value && blueprintById[placing.value].bridge) slideBridge(.5);
  else if (placing.value && blueprintById[placing.value].attaches) changeWall(1);
  else placeTurnGoal += Math.PI / 2;
}
// ---------- loading ----------
const loading = ref(true);
const loadProgress = ref(5);
const loadFailed = ref(false);
function retryGame() { window.location.reload(); }
// Before opening, the game is drawn behind the loading screen at each level until one runs smoothly:
// otherwise the first seconds of playing were spent finding out.
async function chooseQuality() {
  if (!governor || !postProcess || document.hidden || graphics.value !== "auto") return;
  const frame = () => new Promise<number>((done) => requestAnimationFrame(done));
  for (let level = governor.level(); level < QUALITIES.length; level++) {
    governor.set(level);
    const times: number[] = [];
    for (let i = 0, last = await frame(); i < 14; i++) {
      if (!renderer || !postProcess) return; // left meanwhile
      renderer.shadowMap.needsUpdate = i % quality.shadowEvery === 0;
      postProcess.render();
      const now = await frame();
      if (i > 3) times.push(now - last);
      last = now;
    }
    if (times.sort((a, b) => a - b)[times.length >> 1]! < 19) return;
  }
}
async function openGame() {
  try {
    await styleQueued;
    loadProgress.value = 75;
    if (!renderer) return; // left while loading
    // the shaders are prepared in the background before the first picture, not in the middle of the game
    if (house && hearth) house.group.visible = hearth.group.visible = !!inside.value;
    await Promise.race([postProcess?.prepare(), new Promise((done) => setTimeout(done, 12000))]);
    loadProgress.value = 90;
    await chooseQuality();
    if (renderer && world) warmup = geometryWarmup(world.group, touch.value, ...(wonders ? [wonders.group] : []), ...stations.map(st => st.g));
    loadProgress.value = 100;
    prev = performance.now();
    loading.value = false;
  } catch (e) {
    // Never start a playable session without the saved buildings, companions
    // and visuals. Keep simulation and autosave paused until a fresh start.
    console.error(e);
    loadFailed.value = true;
  }
}
let noticeTimer: ReturnType<typeof setTimeout> | undefined;
function say(txt: string) {
  notice.value = txt;
  clearTimeout(noticeTimer);
  // long explanations stay longer: time to read them
  noticeTimer = setTimeout(() => (notice.value = ""), Math.min(12000, 3000 + txt.length * 60));
}
const journal=reactive(newJournal());
const showGhost=ref(true), noticesOn=ref(true);
function saveGame() {
  // A settings change during startup must not overwrite unrestored companions.
  if (loading.value || savedFriends.length || savedPenned.length) return;
  const storedFood = { ...pantry };
  // Commit the gift and the friendship together, even across a reload.
  if (feedAnim) storedFood[feedAnim.meal]++;
  try { localStorage.setItem(KEY, JSON.stringify({
    journal, noticesOn:noticesOn.value, showGhost:showGhost.value, valley, keepOpened, gatheredWeek, chart: chart.save(), excursions: [...visited.value],
    branches: branches.value, stones: stones.value, logs: logs.value, bodyEnergy: Math.round(bodyEnergy.value * 100) / 100, health: health.value, pantry: storedFood, chopped: [...chopped], shelters: shelters.value,
    builds: ownSites(), granary, beeLore:beeLore.value, flightBest:flightBest.value, sawBest:sawBest.value, icePlan:icePlan.value, signals:signals.value, bucketFull: bucketFull.value, bridge: savedBridgeId(),
    lastReview: lastReview.value, lastHouse: lastHouse?.id || null, pets: pets.value.map((m) => m.a.species), petNames: pets.value.map(m => m.nickname || ""), petPens: pets.value.map(m => m.pen || ""), following: companion.value ? pets.value.indexOf(companion.value) : -1, penned: fauna.filter((m) => m.pen && (m.pet || m.flock !== undefined)).map((m) => [m.a.species, m.pen]), pos: inside.value ? doorOf(inside.value) : [player.x, player.z], // inside, the door position is saved
    calm: calm.value, raceBest: raceBest.value, raceRuns: raceRuns.value, skipBest: skipBest.value, diveBest: diveBest.value, rod: hasRod.value, found: [...found.value],
  })); } catch { say("No s’ha pogut desar la partida en aquest dispositiu."); }
}

const learned = computed(() => nodes.filter((n) => completed.value.has(n.id)));
const openDestinations = computed(() => PLACES.filter((l) => placeState.value[l.id] === "open" || placeState.value[l.id] === "complete"));
const destination = ref("");

/* ---------- 3D ---------- */
const canvasEl = ref<HTMLCanvasElement>();
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene, camera: THREE.PerspectiveCamera, world: World;
let character: Character3D | null = null;
// Reuse a single practical light for every appearance and energy level.
const siteLights = new SiteLights();
const antennaGlow = new THREE.PointLight("#ffc37d", 0, 4.8, 1.7);
const shelterObjs: THREE.Group[] = [];
type Beast = { a: Animal; contact?: { since:number; last:number; until:number; spot:[number,number] | null }; nickname?: string; fly?: ReturnType<typeof flightPath>; x: number; z: number; obj: [number, number]; house: [number, number]; radius: number; fleeing: boolean; angle: number; trust?: number; feeding?: boolean; pet?: boolean; pen?: string; exitPen?: { gate: [number, number]; start: number; passed: boolean }; flock?: number; paid?: boolean; wild?: { house: [number, number]; radius: number } };
const fauna: Beast[] = [];
const footing = animalGround(surfaceHeight, waterSurfaceAt, WORLD);
const POPULATION: [Species, number][] = [["boar", 18], ["roeDeer", 14], ["fox", 10], ["squirrel", 20], ["badger", 6], ["genet", 6], ["newt", 9], ["goshawk", 4]];
const player = { x: 0, z: 0, y: 0, vy: 0, grounded: true, dir: 0, running: false, crouching: false, goal: null as null | [number, number] };
// second jump in the air: the character curls into a ball, spins forward and gets an extra push
// The second jump turns you into a ball of fur spinning very fast. Push: a horizontal impulse that keeps
// going in the air (barely any drag) and dies out with ground friction after landing; gravity stays the same.
const airJump = { used: false, spin: 0, vx: 0, vz: 0 };
let spinBallPack: THREE.Object3D | null = null;
let spinBallGhosts: THREE.Object3D[] = [];
let spinBall: { group: THREE.Group; ball: THREE.Group; streaks: THREE.Mesh; trail: THREE.Mesh[]; past: THREE.Vector3[] } | null = null;
// riding a river on a board
let surf: Surf | null = null;
let plotRevision=-1;
let plots:Clearing[]=[];
function syncPlots() {
  if(plotRevision===siteTick.value) return;
  plotRevision=siteTick.value;
  const next:Clearing[]=coffer ? [coffer.clearing] : [], foundations:Clearing[]=[];
  if (rack) next.push(rackPlot);
  next.push([sawBench.x,sawBench.z,0,.68,1.63]);
  for(const st of sites) {
    const bp=blueprintById[st.bp];
    if (bp.bridge && st.built) {
      // Keep the approaches passable on regrowth and when a visitor still
      // has a tree the builder already cut. Leave the channel untouched.
      const half = (st.s?.group.userData.banks?.l ?? bp.bridge.l) / 2;
      for (const distance of [-half, half]) {
        const bank: Clearing = [st.x + distance*Math.cos(st.rot), st.z - distance*Math.sin(st.rot),
          st.rot, 1.65, bp.bridge.w / 2];
        next.push(bank);
        foundations.push(bank);
      }
    }
    if(bp.furniture || bp.inWater || !st.built) continue;
    const size=st.field ? fieldHalf(st.field) : bp.wallHalf || bp.clears || bp.half;
    if(size) {
      const area: Clearing = [st.x,st.z,st.rot,...size];
      next.push(area);
      if (bp.home || st.bp === "shelter") foundations.push(area);
    }
    if (st.bp === "shelter") {
      // The entrance and outdoor hearth extend beyond the circular walls.
      next.push([st.x + Math.sin(st.rot)*SHELTER_FIRE, st.z + Math.cos(st.rot)*SHELTER_FIRE, st.rot, .91, 1.61]);
    }
    if (bp.home) {
      const stairs = stairArea(st.x, st.z, st.rot, st.s?.group.userData.treads ?? bp.home.minSteps, bp.home);
      next.push(stairs);
      foundations.push(stairs);
    }
  }
  if(plots.length===next.length && next.every((b,i)=>b.every((v,k)=>plots[i]![k]===v)))return;
  plots=next;
  syncHouseTrees(foundations);
  grass?.clear(plots);
  forestFloor?.clear(plots);
  // Berry bushes are collectible models, separate from the ground cover.
  for(let i=pickups.length-1;i>=0;i--){
    const item=pickups[i]!;
    if(item.flies || item.kind==="trunk" || !cleared(item.x,item.z,plots,isFruitBush(item.kind)?1.05:.27)) continue;
    scene.remove(item.m);
    if(nearestPickup===item) nearestPickup=null;
    pickups.splice(i,1);
  }
}
let onCrest = false;
let surfDeck = 0; // how high above the water the board is carried by a water ramp
let board: ReturnType<typeof buildBoard> | null = null;
let fish: THREE.Group | null = null;
const fishLeap = { t: -1, side: 1, next: 0, bit: false };
const surfing = ref(false);
// rolling downhill as a ball of fur: gravity along the real slope, bounces like a pinball
type Roll = { vx: number; vz: number; angle: number; slow: number; groundVy: number; pulse: number; charge: number; air: number; fall: number; puff: number };
let roll: Roll | null = null;
const rolling = ref(false);
const canSurf = ref(false);
// races: a line of gates and a clock that starts at the first gate
type Race = { c: Course; next: number; t0: number; gates: ReturnType<typeof buildGate>[]; penalty: number; missed: number; along: number | null; splits: number[]; trace: number[]; note: string; flags: THREE.Group | null };
// your best run of each rolled course: the time at every gate, and where you were ten times a second (the ghost)
type BestRun = { splits: number[]; trace: number[] };
const raceRuns = ref<Record<string, BestRun>>({});
let ghost: THREE.Mesh | null = null;
const rolledRace = () => !!race?.c.rolled && race.next > 0;
let race: Race | null = null;
const racing = ref(false);
const raceView = ref<{ name: string; time: string; gate: string; best: string } | null>(null);
const canRace = shallowRef<Course | null>(null);
const canPen = shallowRef<null | { st: Site; goats: number }>(null);
const raceBest = ref<Record<string, number>>({});
const roomBest = ref<Record<string, { name: string; time: number }>>({});
// Only the permanent courses have generated scenery. A player's gates
// already exist as buildings, and their IDs may change without bound.
const courseScenery = new Map<string, Pick<Race, "gates" | "flags">>();
// day and night from the player's own clock
let sky: Daylight = daylight(new Date());
let skyHour: number | undefined; // only to look at other hours while developing
let lastSky = -1e9;
// The game's own day: it starts at the real hour and then runs at its own pace, a whole day every 30 minutes
// (21 of light, 9 of night, the split with the best-documented precedent), so that nobody plays a whole session in the dark. Date, season and weather stay real.
const DAY_MINUTES = 21, NIGHT_MINUTES = 9;
let gameHour: number | null = null, lastSkyHour = -1;
let night = { from: 24, to: 0, span: 0 };
function advanceDay(dt: number) {
  if (gameHour === null) { const now = new Date(); gameHour = solarHourNow(now, home); night = nightBounds(now, home); }
  const dark = gameHour >= night.from || gameHour < night.to;
  const rate = night.span < 0.5 ? 24 / ((DAY_MINUTES + NIGHT_MINUTES) * 60) : dark ? night.span / (NIGHT_MINUTES * 60) : (24 - night.span) / (DAY_MINUTES * 60);
  gameHour = (gameHour + dt * rate) % 24; // hours per second
}
let stars: ReturnType<typeof buildStars> | null = null;
let wonders: Wonders | null = null;
let pennant: ReturnType<typeof riverPennant> | undefined;
let schools: ReturnType<typeof feedingPools> | undefined;
let troutPool: ReturnType<typeof feedingRun> | undefined;
let rack: ReturnType<typeof makeFishingRack> | null = null;
let coffer: ReturnType<typeof makeCoffer> | null = null;
let keepOpened = false;
let charcoalFire: Fire | undefined;
let grove:ReturnType<typeof makeChestnut> | null = null;
let cacheGifts = 0, nextGift = 0;
function visitKeep() {
  if (!coffer) return;
  const {x,z}=coffer.spot, base=coffer.group.position.y;
  const dist2=(x-player.x)**2+(z-player.z)**2;
  if (!keepOpened && !editor.value && !loading.value && !inside.value && !ride &&
      !fainting && player.grounded && canOpenCache(player.x,player.z,player.y,base,coffer.spot)) {
    keepOpened=true;
    pantry.roastedChestnuts+=3;
    saveGame();
    cacheGifts=3;
    nextGift=time+.45;
  }
  coffer.update(time,dist2<4096?Math.sqrt(dist2):65,keepOpened,reduced);
  if(cacheGifts && time>=nextGift){
    cacheGifts--;
    nextGift=time+.21;
    if (dist2>144 || inside.value) { cacheGifts=0; return; }
    const m=pickupMesh("roastedChestnuts"), initial=coffer.giftOrigin(cacheGifts);
    m.position.copy(initial);
    scene.add(m);
    pickups.push({m,kind:"chestnut",x:initial.x,z:initial.z,flies:.001,y0:initial.y});
  }
}
let dome: ReturnType<typeof buildDome> | null = null;
// the weather where the player lives (only if they turn it on and the browser lets us know where they are)
const WEATHER_KEY = "game-weather-v1";
const weatherOn = ref(false);
const weatherText = ref("");
let home: HomePlace | null = null;
let weather: Weather | null = null;
let lastWeather = -1e9;
let precip: ReturnType<typeof buildPrecipitation> | null = null;
let flash = 0, nextFlash = 0;
const FOG_DAY = new THREE.Color("#b8cadd"), FOG_DUSK = new THREE.Color("#d7a98d"), FOG_NIGHT = new THREE.Color("#0c121c");
const FOG_GREY = new THREE.Color("#9aa1a8");
function buildSpinBall(color: string) {
  const group = new THREE.Group();
  const r = 0.62;
  const ball = woollyMesh(new THREE.SphereGeometry(r, 48, 32), color, 0.12);
  // speed streaks: bright smeared arcs painted around the spin axis, so the spin reads as a blur
  const cv = document.createElement("canvas");
  cv.width = 256; cv.height = 128;
  const c = cv.getContext("2d")!;
  for (let k = 0; k < 7; k++) {
    const y = 10 + k * 17 + (k % 2) * 5, x0 = (k * 83) % 256, len = 120 + (k % 3) * 40;
    const gr = c.createLinearGradient(x0, 0, x0 + len, 0);
    gr.addColorStop(0, "rgba(255,255,255,0)");
    gr.addColorStop(1, "rgba(255,255,255,0.85)");
    c.fillStyle = gr;
    c.fillRect(x0, y, len, 4 + (k % 2) * 3);
    c.fillRect(x0 - 256, y, len, 4 + (k % 2) * 3);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  // the sphere's U runs around its Y axis; the ball spins around X, so the streak sphere is turned onto X
  const streaks = new THREE.Mesh(
    new THREE.SphereGeometry(r + 0.14, 32, 16).rotateZ(Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }),
  );
  streaks.userData.noAO = true;
  ball.add(streaks);
  group.add(ball);
  // a short ghost trail behind the ball
  const trail = [0.32, 0.2, 0.11].map((o) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r + 0.05, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: o, depthWrite: false }));
    m.userData.noAO = true;
    return m;
  });
  group.visible = false;
  return { group, ball, streaks, trail, past: [] as THREE.Vector3[] };
}
// obstacle grid to quickly find the ones near you
const CELL = 4;
const grid = new Map<string, Solid[]>();
function solidCell(o: Solid) {
  return `${Math.floor(o[0] / CELL)},${Math.floor(o[1] / CELL)}`;
}
function addSolid(o: Solid) {
  const k = solidCell(o);
  const cell = grid.get(k);
  if (cell) cell.push(o);
  else grid.set(k, [o]);
}
function removeSolid(o: Solid) {
  const key = solidCell(o);
  const cell = grid.get(key);
  if (!cell) return;
  const i = cell.indexOf(o);
  if (i !== -1) cell.splice(i,1);
  if (cell.length === 0) grid.delete(key);
}
function indexSolids() {
  grid.clear();
  for (const o of world.solids) if (!missingTrunks.has(o)) addSolid(o);
  // Structures keep their own collider list. Re-index those too when
  // rebuilding the fixed landscape after the real rock meshes arrive.
  for (const site of sites) for (const o of site.solids) addSolid(o);
}
const PLAYER_RADIUS = 0.55;
// lift: how high above the ground you are (a jump clears the low obstacles)
function groundWithVault(x: number, z: number) {
  return Math.max(surfaceHeight(x,z), vaultFloor(x,z,heightAt));
}
function moveOutside(nx: number, nz: number, walking=false): [number, number] {
  const { x, z, y, grounded } = player;
  const surface = lineAt(nx,nz) ? groundWithVault : surfaceHeight;
  const [tx, tz] = mount
    ? mountedStep(x,z,nx,nz,y,surface,mount.a.species==="boar")
    : walking && grounded && !climbHeld && !keys.has("y")
      ? walkStep(x,z,nx,nz,y,surface)
      : terrainStep(x,z,nx,nz,y,surface);
  const lift = y - surface(tx, tz);
  // Only short obstacles with a known top can be cleared in mid-air.
  const [rx, rz] = resolveCollision(tx, tz, grounded ? Math.max(0, y - surface(x, z)) : lift, walking && grounded);
  // A tree or a building may push the player into the wall a second time.
  if (rx === tx && rz === tz) return [tx, tz];
  // An overlap with a moving animal can push farther than a full step.
  // Limit the correction to this frame's available travel.
  if (walking && !mount) {
    const budget = Math.hypot(nx - x, nz - z);
    const distance = Math.hypot(rx - x, rz - z);
    if (distance > budget) {
      const px = x + (rx - x) * budget / distance, pz = z + (rz - z) * budget / distance;
      return traversable(x, z, px, pz, y, surface) ? [px, pz] : [x, z];
    }
  }
  return traversable(x, z, rx, rz, y, surface) ? [rx, rz] : [x, z];
}
function staticCollision(x: number, z: number, lift: number): [number, number] {
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    for (const [ox, oz, r, hgt] of grid.get(`${cx + i},${cz + j}`) || []) {
      if (hgt !== undefined && lift > hgt) continue;
      const dx = x - ox, dz = z - oz, d = Math.hypot(dx, dz), min = r + PLAYER_RADIUS;
      if (d >= min) continue;
      // A post can be placed exactly under a player by a room update.
      if (d <= 1e-4) { z = oz + min; continue; }
      x = ox + (dx / d) * min;
      z = oz + (dz / d) * min;
    }
  }
  return [x, z];
}
function dryShoulder(x: number, z: number, y: number) {
  if (Math.abs(x)>=WORLD.W/2-10 || Math.abs(z)>=WORLD.D/2-10) return false;
  const water=waterSurfaceAt(x,z);
  if (water!==null && water-y>.3) return false;
  const [u,v]=staticCollision(x,z,0);
  return x===u && z===v;
}
function makeRoom(f: Beast, dx: number, dz: number) {
  if (f.pen || f.feeding || f.flock!==undefined || (f.x-player.x)*dx+(f.z-player.z)*dz<=0) return;
  const hit=f.contact;
  if (hit && hit.until>time) return;
  if (!hit || time-hit.last>.12) {
    f.contact={since:time,last:time,until:0,spot:null};
    return;
  }
  hit.last=time;
  if(time-hit.since<.16)return;
  const side=(f.x-player.x)*dz-(f.z-player.z)*dx;
  hit.spot=passingSpot(f.x,f.z,dx,dz,side,surfaceHeight,dryShoulder);
  hit.until=time+(hit.spot ? 1.45 : .4);
}
function resolveCollision(tx: number, tz: number, lift = 0, walking=false): [number, number] {
  const pos = staticCollision(tx, tz, lift);
  if (inside.value) return pos;
  let [x, z] = pos;
  for (const f of fauna) {
    if (Math.abs(f.x-x) > 3 || Math.abs(f.z-z) > 3 || f === mount || !f.a.group.visible || f.fly || f.a.aquatic) continue;
    const space = animalSpace(f.a.species, f.a.group.rotation.y, x-f.x, z-f.z, player.y-f.a.group.position.y,
      mount ? .93 : BODY_RADIUS, player.x-f.x, player.z-f.z);
    if (space) {
      // Only actual walking input, never a collision probe or a landing.
      if (walking) makeRoom(f,tx-player.x,tz-player.z);
      x = f.x + space[0]; z = f.z + space[1];
    }
  }
  // An animal turning beside a wall must not push us through it.
  let final = x === pos[0] && z === pos[1] ? pos : staticCollision(x, z, lift);
  for (const st of homes) {
    if (!st.s || Math.abs(final[0]-st.x)>13 || Math.abs(final[1]-st.z)>13) continue;
    const home = blueprintById[st.bp].home!, group = st.s.group;
    final = homeContact(home, visibleBuilt(st), group.userData.treads, st, group.position.y, player,
      final[0], final[1], BODY_RADIUS) ?? final;
  }
  for (const deck of bridges.values()) {
    if (Math.abs(deck.x-player.x)>12 || Math.abs(deck.z-player.z)>12) continue;
    final = bridgeContact(deck, player, final[0], final[1], BODY_RADIUS) ?? final;
  }
  return final;
}
// indoors the body is a circle as wide as it looks, and the furniture is rectangles: it stops at their edges
const BODY_RADIUS = 0.63, ROOM_EDGE = 0.66;
function outOfFurniture(x: number, z: number): [number, number] {
  for (const [x0, x1, z0, z1] of house?.boxes || []) {
    const qx = Math.max(x0, Math.min(x1, x)), qz = Math.max(z0, Math.min(z1, z));
    const dx = x - qx, dz = z - qz, d = Math.hypot(dx, dz);
    if (d >= BODY_RADIUS) continue;
    if (d > 1e-4) { x = qx + (dx / d) * BODY_RADIUS; z = qz + (dz / d) * BODY_RADIUS; continue; }
    // the centre is inside the rectangle: out through the nearest side
    const left = x - x0, right = x1 - x, back = z - z0, front = z1 - z, least = Math.min(left, right, back, front);
    if (least === left) x = x0 - BODY_RADIUS; else if (least === right) x = x1 + BODY_RADIUS; else if (least === back) z = z0 - BODY_RADIUS; else z = z1 + BODY_RADIUS;
  }
  return [x, z];
}
let jumpRequested = false;
// forgiving jumps, as in platform games: a press just before landing still counts (buffer), and so does one just
// after leaving the ground, e.g. when the ball flies off a bump on a descent (coyote time)
const jump = makeJump();
let takeoffY = 0;
let lightOn = false; // G, right click or right trigger
let beamLight: THREE.Mesh | null = null;
let focusLight: THREE.SpotLight | null = null;
const flyingStones: { m: THREE.Mesh; v: THREE.Vector3; life: number; skips?: number; budget?: number; carry?: number }[] = [];
function prepareLight() {
  const geo = new THREE.ConeGeometry(4.5, 20, 24, 1, true).translate(0, -10, 0).rotateX(-Math.PI / 2);
  beamLight = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: "#ffe2a0", transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  beamLight.visible = false;
  scene.add(beamLight);
  focusLight = new THREE.SpotLight("#ffd590", 0, 26, 0.42, 0.5, 1.2);
  scene.add(focusLight, focusLight.target);
}
/* ---------- stone skipping ---------- */
const canSkip = ref(false);
const skipCharge = ref<number | null>(null);
const skipCount = ref<number | null>(null);
const skipBest = ref(0);
let skipSince = 0, skipLast = 0, skipPointer = -1;
const bankStones:ReturnType<typeof bankMarkers>=[];
const freeStone=ref(false), skipRoom=ref(0), releasedSkips=ref(0);
const skipReady=computed(()=>skipCharge.value===null ? releasedSkips.value :
  Math.min(skipRoom.value,skipBudget(skipCharge.value)));
const aimStone=shoreProbe(waterSurfaceAt,surfaceHeight);
let skipPlan:ReturnType<typeof stonePlan>=null;
let skipYaw=0, measuredAt=0;
let skipRing: THREE.InstancedMesh<THREE.RingGeometry,THREE.MeshBasicMaterial> | null = null;
const waitingRing=new THREE.Color(0xdee8ee), readyRing=new THREE.Color(0xffcc56), hitRing=new THREE.Color(0x66f5ce);
let lastReady=-1, lastHit=-1;
function colourRings(){
  const ready=skipReady.value, hit=skipCount.value||0;
  if(!skipRing || (ready===lastReady && hit===lastHit))return;
  lastReady=ready; lastHit=hit;
  for(let i=0;i<skipRing.count;i++)skipRing.setColorAt(i,i<hit?hitRing:i<ready?readyRing:waitingRing);
  if(skipRing.instanceColor)skipRing.instanceColor.needsUpdate=true;
}
function holdStone(e: PointerEvent) {
  if (e.button!==0 || skipCharge.value!==null) return;
  skipStart();
  if (skipCharge.value===null) return;
  skipPointer=e.pointerId;
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
}
function releaseStone(e: PointerEvent) {
  if (e.pointerId===skipPointer) skipRelease();
}
function cancelSkip(e?: Event) {
  if (e && "pointerId" in e && e.pointerId!==skipPointer) return;
  skipPointer=-1;
  if(skipCount.value!==null)return;
  skipPlan=null;
  skipCharge.value=null;
  if (skipRing) skipRing.visible=false;
}
// One query at release preparation, not a raycast through all the foliage.
function clearThrowView(target:{x:number; z:number}) {
  const {x,z}=camera.position;
  const dx=target.x-x,dz=target.z-z,length2=dx*dx+dz*dz;
  if (length2<.01) return false;
  let clear=true;
  treeIndex?.near(x+dx*.5,z+dz*.5,Math.sqrt(length2)*.5+1,i=>{
    const tree=worldTrees[i]!;
    if (!clear || missingTrees.has(tree.key)) return;
    const u=tree.x-x,v=tree.z-z,t=(u*dx+v*dz)/length2;
    if (t>0 && t<1 && (u-t*dx)**2+(v-t*dz)**2<.6**2) clear=false;
  });
  return clear;
}
function measureThrow(){
  measuredAt=time;
  skipYaw=azimuth;
  skipPlan=stonePlan(player,azimuth,waterSurfaceAt,surfaceHeight,clearThrowView);
  skipRoom.value=skipPlan?.contacts.length??0;
  if(!skipRing){
    skipRing=new THREE.InstancedMesh(new THREE.RingGeometry(.305,.4,32).rotateX(-Math.PI/2),
      new THREE.MeshBasicMaterial({transparent:true,opacity:.91,depthWrite:false,toneMapped:false}),maxSkips);
    skipRing.renderOrder=10;
    scene.add(skipRing);
  }
  const rings=skipRing, transform=new THREE.Matrix4();
  rings.count=skipRoom.value;
  skipPlan?.contacts.forEach((p,i)=>{
    const size=1-i*.095;
    rings.setMatrixAt(i,transform.makeScale(size,size,size).setPosition(p.x,p.y+.055,p.z));
  });
  rings.instanceMatrix.needsUpdate=true;
  rings.computeBoundingSphere();
  rings.visible=rings.count>0;
  lastReady=-1;
  colourRings();
}
function skipStart() {
  if (skipCharge.value!==null || skipCount.value!==null || !canSkip.value) return;
  if (!stones.value && !practiceBank(player,surfaceHeight)) { say("Et cal una pedra. Busca’n a la vora del riu."); return; }
  skipSince=time;
  skipCharge.value=0;
  measureThrow();
  stepVelocity.x=stepVelocity.z=0;
  player.goal=null;
}
function skipRelease() {
  if (skipCharge.value===null) return;
  const power=skipCharge.value;
  const practice=practiceBank(player,surfaceHeight);
  if (!skipPlan || (!practice && !stones.value) || !canSkip.value || power<.16) {
    if(!skipPlan)say("Apunta al llarg de l’aigua.");
    else if(power<.16)say("Mantén premut i deixa anar a la franja daurada.");
    cancelSkip();
    return;
  }
  const {target}=skipPlan;
  const {dx,dz,speed,lift}=target;
  releasedSkips.value=skipReady.value;
  skipLast=power;
  skipPointer=-1;
  skipPlan=null;
  skipCharge.value=null;
  skipCount.value=0;
  if(skipRing)skipRing.count=releasedSkips.value;
  canSkip.value=false;
  if(!practice)stones.value--;
  const m=new THREE.Mesh(lumpyGeometry(.2,.2,2),realistic?.materials.rock || stoneMat);
  m.scale.set(1,.35,1);
  m.position.set(target.startX,player.y+release.up,target.startZ);
  m.castShadow=true;
  scene.add(m);
  flyingStones.push({m,v:new THREE.Vector3(dx*speed,lift,dz*speed),life:8,skips:0,budget:skipBudget(power)});
  player.dir=Math.atan2(dx,dz);
  saveGame();
}
function skipDone(n: number) {
  skipCount.value=null;
  if(skipRing)skipRing.visible=false;
  // Refresh shoreline actions this frame. A quick second T must not
  // fall through to a normal throw while the HUD is waiting to refresh.
  lastMap=-Infinity;
  if (n <= 0) { say("Apunta al llarg del riu i deixa anar a la franja daurada."); return; }
  const record = n > skipBest.value;
  if(record){
    skipBest.value=n;
    for(const st of sites)if(st.bp==="fountain" && st.owner===undefined && st.s)displayRecord(st.s.group,n);
  }
  const prize = n >= 5 ? n : 0;
  stones.value += prize;
  say(`${n} ${n === 1 ? "saltiró" : "saltirons"}.${record ? " És el teu rècord." : ` El teu rècord és ${skipBest.value}.`}${prize ? ` +${prize} pedres.` : ""}`);
  saveGame();
}
function throwStone() {
  if (stones.value <= 0) { say("No tens pedres. En trobaràs prop dels rius i els camins."); return; }
  stones.value--;
  const dir = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
  const m = new THREE.Mesh(lumpyGeometry(0.2, 0.2, 2), realistic?.materials.rock || stoneMat);
  m.position.set(player.x, player.y + 1.8, player.z);
  m.castShadow = true;
  scene.add(m);
  flyingStones.push({ m, v: dir.multiplyScalar(26).setY(7), life: 3 });
  player.dir = Math.atan2(-Math.sin(azimuth), -Math.cos(azimuth));
  saveGame();
}
const keys = new Set<string>();
let travelSpeed = WALK_SPEED;
const stepVelocity = { x: 0, z: 0 }; // the step actually being taken, eased towards what you ask for
const goalCheck = { best: Infinity, t: 0 }; // walking to a goal on your own: closest so far and when
let raf = 0;
const manualZoom = ref(false);
const ZOOM_KEY = "game-camera-distance";
function saveZoom() {
  try {
    if (manualZoom.value) localStorage.setItem(ZOOM_KEY,String(camBeforeBed?.[2] ?? camDistance));
    else localStorage.removeItem(ZOOM_KEY);
  } catch { /* session only */ }
}
let camDistance = 10.1, azimuth = 0.34, tilt = 0.12; // 0.12 = straight view, 1.2 = from above

const safe = shallowRef<null | { heading: string; sub: string; place: Place | null }>(null);
const safeOpen = ref(false); // the place panel is folded into a small tab until you open it
const editor = ref(false);
const editorPanel = ref<HTMLElement|null>(null);
let fitting: ReturnType<typeof fittingRoom> | undefined;
let previewTurn = -.21;
let previewDrag: {id:number; x:number} | undefined;
function endPreviewDrag(e: PointerEvent) {
  if (previewDrag?.id === e.pointerId) previewDrag = undefined;
  if (down?.id === e.pointerId) releaseMouse();
  fingers.delete(e.pointerId);
}
const currentZone = ref("");
const currentWonder = ref<keyof typeof WONDERS | null>(null);
// "la fageda de la boira" → "La fageda de la boira" (the key or the name)
const wonderTitle = (k: string) => { const n = (WONDERS as Record<string, { name: string }>)[k]?.name ?? k; return n.charAt(0).toUpperCase() + n.slice(1); };
const MIST_COLOR = new THREE.Color("#d9e0dc");
let woodHaze = 0;
const HAZE_COLOR = new THREE.Color("#bac7c7");
const fogBase = { near: 140, far: 950, color: new THREE.Color("#b8cadd") };
const helpOpen = ref(false);

// ---------- friends (multiplayer) ----------
const network = useGameNetwork();
const { public: roomConfig } = useRuntimeConfig();
const roomsAvailable = import.meta.dev || !!(roomConfig.reverbHost && roomConfig.reverbKey);
const chatOpen=ref(false);
watch(network.state, () => {chatOpen.value=false;});
// Guests follow the creator's hour. A sleeping guest can advance the room,
// but only the sleeper recovers health and energy. Keep an in-flight packet
// from rolling dawn back to the previous night.
let lastClockSample = -1, dawnUntil = 0;
function advanceToDawn() {
  gameHour = night.to + .4;
  dawnUntil = performance.now() + 2000;
  outsideLight = null;
  updateSky(true);
}
network.on("dawn", data => {
  const id = (data as {from?: number} | null)?.from;
  const peer = typeof id === "number" ? network.friends.value.get(id) : null;
  if (network.owner() !== null && peer?.state && !peer.away && canSkipNight()) advanceToDawn();
});
network.on("reset", () => { lastClockSample = -1; dawnUntil = 0; });
function syncRoomHour(now: number) {
  const packet = network.hostHour(now);
  if (!packet || packet.seen <= lastClockSample) return;
  lastClockSample = packet.seen;
  if (now < dawnUntil || gameHour === null || Math.abs(packet.hour - gameHour) < .012) return;
  if (Math.abs(packet.hour - gameHour) > .25) outsideLight = null;
  gameHour = packet.hour;
}
const friendsOpen = ref(false);
const typedCode = ref("");
const friendList = computed(() => { void network.version.value; return [...network.friends.value.values()]; });
const playingFriends = computed(() => friendList.value.filter(a => a.state && !a.away).map(a => a.id));
const NETWORK_ERROR_TEXT: Record<string, string> = {
  login_required: "Entra amb el teu compte per accedir a les sales.",
  not_found: "No hi ha cap partida amb aquest codi. Revisa'l amb qui te l'ha passat.",
  no_server: "Ara no es pot connectar amb el servidor del joc. Torna-ho a provar d'aquí a una estona.",
};
type VisibleFriend = { p: Character3D; label: THREE.Sprite; x: number; y: number; z: number; dir: number; key: string };
const visibleFriends = new Map<number, VisibleFriend>();
function nameLabel(name: string) {
  const cv = document.createElement("canvas");
  cv.width = 512; cv.height = 128;
  const c = cv.getContext("2d")!;
  c.font = "700 56px system-ui, sans-serif";
  const w = Math.min(500, c.measureText(name).width + 56);
  c.fillStyle = "rgba(16, 25, 20, 0.82)";
  c.beginPath(); c.roundRect((512 - w) / 2, 22, w, 84, 42); c.fill();
  c.fillStyle = "#f1ede4"; c.textAlign = "center"; c.textBaseline = "middle";
  c.fillText(name, 256, 66, 460);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  sp.scale.set(2.4, 0.6, 1);
  sp.renderOrder = 10;
  sp.userData.noAO = true; // ambient occlusion would smear the label into a dark wedge
  return sp;
}
function removeFriend(id: number) {
  const v = visibleFriends.get(id);
  if (!v) return;
  scene.remove(v.p.group, v.label);
  v.label.material.map?.dispose(); v.label.material.dispose();
  visibleFriends.delete(id);
}
let playerBefore = [0, 0];
function updateFriends(dt: number, time: number) {
  const isWalking = Math.hypot(player.x - playerBefore[0]!, player.z - playerBefore[1]!) > dt * 0.5;
  playerBefore = [player.x, player.z];
  const now = performance.now();
  syncRoomHour(now);
  network.send({ hour: network.owner() === network.me() ? gameHour ?? undefined : undefined, x: player.x, y: player.y, z: player.z, dir: player.dir, walking: isWalking, running: player.running, inside: inside.value?.id ?? "", bed: sleeping.value ? bedKey : "", nest: character?.nest.on ? character.nest.side : 0, look: { ...look } as Look }, now);
  for (const id of visibleFriends.keys()) if (!network.friends.value.has(id)) removeFriend(id);
  for (const a of network.friends.value.values()) {
    const s = a.state;
    if (!s) continue;
    let v = visibleFriends.get(a.id);
    if (a.away) {
      if (v) v.p.group.visible = v.label.visible = false;
      continue;
    }
    const key = JSON.stringify(s.look);
    if (v && v.key !== key) { removeFriend(a.id); v = undefined; }
    if (!v) {
      const p = buildCharacter(s.look);
      p.group.traverse((o) => ((o as THREE.Mesh).castShadow = true));
      const label = nameLabel(a.name || s.look.name || "Amic");
      scene.add(p.group, label);
      v = { p, label, x: s.x, y: s.y, z: s.z, dir: s.dir, key };
      visibleFriends.set(a.id, v);
      styleMeshes(p.group);
    }
    // Both outside or in the same room.
    const visible = (s.inside || "") === (inside.value?.id ?? "");
    v.p.group.visible = visible;
    v.label.visible = visible && !s.nest && !(hide && amSeeker() && !hide.found.has(a.id)); // the seeker gets no name floating over a hiding place
    const k = Math.min(1, dt * 10);
    v.x += (s.x - v.x) * k; v.y += (s.y - v.y) * k; v.z += (s.z - v.z) * k;
    let dg = s.dir - v.dir; dg = Math.atan2(Math.sin(dg), Math.cos(dg)); v.dir += dg * k;
    v.p.group.position.set(v.x, v.y, v.z);
    v.p.group.rotation.y = v.dir;
    v.p.group.scale.setScalar(PLAYER_SCALE);
    // asleep in a bed; next to someone, a ball of fur (the one by the pillow breathes out of step with the other)
    v.p.nest.on = !!s.nest; v.p.nest.side = s.nest || 1; v.p.nest.phase = (s.nest || 0) < 0 ? Math.PI : 0;
    v.p.run.on = s.running;
    v.p.animate(time, s.walking, 100, s.bed ? "asleep" : "normal");
    v.label.position.set(v.x, v.y + 2.6, v.z);
  }
}
/* ---------- hide and seek with friends ----------
   Whoever starts it seeks. The seeker counts with the screen covered while the others hide within HIDE_AREA metres
   of where it started; then the seeker has HIDE_TIME to walk up to each one. Names over heads and dots on the map
   are off for the seeker while it lasts. It pays in branches: two for each one found, four for staying hidden. */
const HIDE_COUNT = 30, HIDE_TIME = 180, HIDE_AREA = 150, HIDE_REACH = 4;
type Hide = { seeker: number; seekerName: string; x: number; z: number; seekAt: number; endAt: number; found: Set<number>; hiders: Set<number>; over: boolean; outSince: number };
let hide: Hide | null = null;
const hideView = ref<null | { role: string; line: string; counting: number }>(null);
const amSeeker = () => !!hide && hide.seeker === network.me();
function startHide() {
  if (hide) return;
  if (network.state.value !== "inside" || !playingFriends.value.length) { say("Per jugar a fet i amagar hi ha d'haver algun amic a la partida."); return; }
  if (inside.value || race) { say("Surt a fora i acaba la cursa abans de començar."); return; }
  const now = performance.now();
  hide = { seeker: network.me(), seekerName: myName(), x: player.x, z: player.z, seekAt: now + HIDE_COUNT * 1000, endAt: now + (HIDE_COUNT + HIDE_TIME) * 1000, found: new Set(), hiders: new Set(playingFriends.value), over: false, outSince: 0 };
  network.emit("hide", { seeker: network.me(), name: myName(), x: player.x, z: player.z, count: HIDE_COUNT, time: HIDE_TIME });
  friendsOpen.value = false;
  say(`Pares tu. Compta fins a ${HIDE_COUNT} amb la pantalla tapada mentre s'amaguen.`);
}
network.on("hide", (d) => {
  const { seeker, name, x, z, count, time: secs } = d as { seeker: number; name: string; x: number; z: number; count: number; time: number };
  if (hide || document.hidden) return;
  const now = performance.now();
  hide = { seeker, seekerName: name, x, z, seekAt: now + count * 1000, endAt: now + (count + secs) * 1000, found: new Set(), hiders: new Set([network.me(), ...playingFriends.value].filter(id => id !== seeker)), over: false, outSince: 0 };
  say(`${name} para a fet i amagar. Tens ${count} segons per amagar-te a menys de ${HIDE_AREA} m d'on ha començat (el cercle del mapa).`);
});
network.on("hideFound", (d) => {
  const { id, name, why } = d as { id: number; name: string; why?: string };
  if (!hide || !hide.hiders.has(id) || hide.found.has(id)) return;
  hide.found.add(id);
  if (id === network.me()) say(why === "out" ? byGender("Has sortit de la zona: compta com a trobat.", "Has sortit de la zona: compta com a trobada.", "Has sortit de la zona: compta com si t'haguessin trobat.") : `${hide.seekerName} t'ha trobat.`);
  else say(why === "out" ? `${name} ha sortit de la zona: compta com si l'haguessin trobat.` : `${amSeeker() ? "Has trobat" : `${hide.seekerName} ha trobat`} ${name}.`);
});
network.on("hideEnd", (d) => { if (hide && !hide.over) finishHide((d as { why: string }).why, false); });
function leaveHide(id: unknown) {
  if (!hide || hide.over || typeof id !== "number") return;
  if (id === hide.seeker) { finishHide("gone", false); return; }
  // Visitors arriving after the count began are spectators. Don't count
  // them as targets, or wait three minutes for somebody who has left.
  if (!hide.hiders.delete(id)) return;
  hide.found.delete(id);
  if (!hide.hiders.size) finishHide("stop", false);
}
network.on("left", leaveHide);
network.on("away", leaveHide);
function finishHide(why: string, tell = true) {
  if (!hide || hide.over) return;
  hide.over = true;
  if (tell) network.emit("hideEnd", { why });
  const n = hide.found.size, total = hide.hiders.size, left = Math.max(0, total - n);
  let prize = 0;
  if (why !== "gone" && why !== "stop") prize = amSeeker() ? n * 2 : hide.found.has(network.me()) ? 0 : 4;
  branches.value += prize;
  const head = why === "all" ? "Tots trobats." : why === "time" ? `S'ha acabat el temps: ${left === 1 ? "n'ha quedat 1 sense trobar" : `n'han quedat ${left} sense trobar`}.` : why === "gone" ? "Qui parava ha marxat de la partida." : "S'ha aturat el joc.";
  say(`Fet i amagar: ${head}${prize ? ` +${prize} branques.` : ""}`);
  hide = null; hideView.value = null;
  if (prize) saveGame();
}
function updateHide() {
  if (!hide) return;
  const now = performance.now(), h = hide, me = network.me();
  const counting = Math.max(0, Math.ceil((h.seekAt - now) / 1000));
  const left = Math.max(0, Math.ceil((h.endAt - now) / 1000)), mmss = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  if (amSeeker()) {
    if (!counting) {
      // walk up to someone and they are found (only the seeker decides, and tells everybody)
      for (const [id, v] of visibleFriends) {
        if (!h.hiders.has(id) || h.found.has(id) || !v.p.group.visible) continue;
        if (Math.hypot(v.x - player.x, v.z - player.z) < HIDE_REACH && Math.abs(v.y - player.y) < 4) {
          const name = network.friends.value.get(id)?.name || "un amic";
          h.found.add(id);
          network.emit("hideFound", { id, name });
          say(`Has trobat ${name}.`);
        }
      }
      if (h.found.size >= h.hiders.size) { finishHide("all"); return; }
      if (now >= h.endAt) { finishHide("time"); return; }
    }
    hideView.value = { role: "Pares tu", line: counting ? `Comptant: ${counting}` : `Trobats ${h.found.size} de ${h.hiders.size} · ${mmss}`, counting };
  } else {
    // a hider who leaves the area for five seconds counts as found
    const out = Math.hypot(player.x - h.x, player.z - h.z) > HIDE_AREA;
    if (!h.found.has(me) && !counting && out) {
      h.outSince ||= now;
      if (now - h.outSince > 5000) { h.found.add(me); network.emit("hideFound", { id: me, name: myName(), why: "out" }); say(byGender("Has sortit de la zona: compta com a trobat.", "Has sortit de la zona: compta com a trobada.", "Has sortit de la zona: compta com si t'haguessin trobat.")); }
    } else h.outSince = 0;
    hideView.value = { role: h.found.has(me) ? "T'han trobat" : counting ? "Amaga't" : "Amagat", line: counting ? `${h.seekerName} comença a buscar en ${counting}` : out && !h.found.has(me) ? `Torna a la zona · ${mmss}` : `${h.seekerName} busca · ${mmss}`, counting: 0 };
  }
}
let forcedSnow: number | null = null; // development: settled snow set by hand
const mapOpen = ref(false);
watch(mapOpen, open => {
  mapDrag=null;
  if (open) { releaseKeys(); preparePoints(); }
});
const miniEl = ref<HTMLCanvasElement>();
const mapEl = ref<HTMLCanvasElement>();
let mapBackdrop: HTMLCanvasElement | null = null;
// contour lines (world units, origin at the map's corner): thin every 5 m of height, thick every 25 m
let mapContours: { thin: Path2D; thick: Path2D } | null = null;
const MW = WORLD.W, MD = WORLD.D; // world size
// Keep the linework as vectors at every zoom. The minimap moves ten
// times a second, but the bends, dashes and shorelines don't change.
function mapLinework() {
  function line(points: readonly { x: number; y: number }[]) {
    const path = new Path2D();
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
    for (const { x, y } of points) {
      path.lineTo(x, y);
      left = Math.min(left, x); right = Math.max(right, x);
      top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { path, left, right, top, bottom };
  }
  const paths = worldPaths().map(c => ({ ...line(c.points), track: c.track, summit: c.points === summitTrail }));
  const streams = rivers().map(line);
  const shore = line([...Array.from({ length: 146 }, (_,i)=>{
    const x=140+8*i;
    return {x,y:coast(x)};
  }),{x:1300,y:1100},{x:140,y:1100}]);
  const pools = POOLS.map(([x, z, radius]) => line(Array.from({ length: 64 }, (_, i) => {
    const a = i * Math.PI / 32, r = lakeRadius(radius, a);
    return { x: x + Math.cos(a) * r, y: z + Math.sin(a) * r };
  })));
  return (ctx: CanvasRenderingContext2D, scale: number, x: number, y: number, w: number, h: number, mini: boolean) => {
    // Include round caps and both sides of the widest river casing.
    const pad = 4 * scale + 3;
    const visible = (p: ReturnType<typeof line>) =>
      x + p.left * scale <= w + pad && x + p.right * scale >= -pad &&
      y + p.top * scale <= h + pad && y + p.bottom * scale >= -pad;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    for (const p of paths) {
      if ((!p.track && !p.summit && scale < .85) || !visible(p)) continue;
      ctx.strokeStyle = p.summit ? "#80381a" : p.track ? "#795c40" : "#966c49";
      ctx.lineWidth = Math.max(.95, Math.min(5, (p.track ? 3 : 2) * scale)) / scale;
      ctx.setLineDash(p.track ? [] : [4 / scale, 3 / scale]);
      ctx.stroke(p.path);
    }
    ctx.setLineDash([]);
    streams.forEach((p, i) => {
      if (!visible(p)) return;
      const width = Math.max(i === 0 ? 3 : 1.55, (i === 0 ? 7 : 4) * scale);
      if (!mini) {
        ctx.strokeStyle = "#f2f2da";
        ctx.lineWidth = (width + 1.65) / scale;
        ctx.stroke(p.path);
      }
      ctx.strokeStyle = i === 0 ? "#166287" : "#3186a4";
      ctx.lineWidth = width / scale;
      ctx.stroke(p.path);
    });
    ctx.fillStyle = "#237a99";
    for (const p of pools) if (visible(p)) ctx.fill(p.path);
    if (visible(shore)) ctx.fill(shore.path);
    ctx.restore();
  };
}
let drawLinework: ReturnType<typeof mapLinework>;
function prepareMapBackdrop() {
  // a relief image painted with the terrain colours, one pixel per unit
  const c = document.createElement("canvas");
  c.width = MW / 2; c.height = MD / 2; // half size: a quarter of the memory, and it is never shown bigger than this
  const x2 = c.getContext("2d")!;
  x2.scale(0.5, 0.5);
  // the coarse tiles carry a colour every 10 m: painted small and stretched smooth, they make the relief picture
  const STEP = 10, small = document.createElement("canvas");
  small.width = Math.ceil(MW / STEP) + 1; small.height = Math.ceil(MD / STEP) + 1;
  const xs = small.getContext("2d")!;
  for (const tile of world.ground.coarse()) {
    const pos = tile.geometry.attributes.position as THREE.BufferAttribute, col = tile.geometry.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < (tile.geometry.userData.surface as number); i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = pos.getY(i);
      const shadow = 1.12 + Math.min(0.3, h * 0.006);
      xs.fillStyle = `rgb(${col.getX(i) * 255 * shadow | 0},${col.getY(i) * 255 * shadow | 0},${col.getZ(i) * 255 * shadow | 0})`;
      xs.fillRect(Math.round((x + MW / 2) / STEP), Math.round((z + MD / 2) / STEP), 1, 1);
    }
  }
  x2.imageSmoothingEnabled = true; x2.imageSmoothingQuality = "high";
  x2.drawImage(small, -STEP / 2, -STEP / 2, small.width * STEP, small.height * STEP);
  // the shape of the land: heights read every 8 m give a shading (light from the north-west) and the contour lines
  const G = 8, gw = Math.floor(MW / G) + 1, gh = Math.floor(MD / G) + 1, hs = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) hs[j * gw + i] = heightAt(i * G - MW / 2, j * G - MD / 2);
  const shade = document.createElement("canvas");
  shade.width = gw; shade.height = gh;
  const xh = shade.getContext("2d")!, img = xh.createImageData(gw, gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const at = (a: number, b: number) => hs[Math.max(0, Math.min(gh - 1, b)) * gw + Math.max(0, Math.min(gw - 1, a))]!;
    // slopes over 48 m: the big shapes, not every small ridge
    const dx = (at(i + 3, j) - at(i - 3, j)) / (6 * G), dz = (at(i, j + 3) - at(i, j - 3)) / (6 * G);
    const lit = (-dx * -0.6 + 1 * 0.55 - dz * -0.6) / Math.hypot(dx, 1, dz); // normal (-dx, 1, -dz) · light
    const v = Math.max(0, Math.min(255, 128 + (lit - 0.55) * 150)), k = (j * gw + i) * 4;
    img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  xh.putImageData(img, 0, 0);
  x2.globalCompositeOperation = "overlay";
  x2.drawImage(shade, -G / 2, -G / 2, gw * G, gh * G);
  x2.globalCompositeOperation = "source-over";
  const thin = new Path2D(), thick = new Path2D();
  let top = 0;
  for (const h of hs) top = Math.max(top, h);
  for (let level = 5; level < top; level += 5) {
    const path = level % 25 === 0 ? thick : thin;
    for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
      const a = hs[j * gw + i]!, b = hs[j * gw + i + 1]!, c2 = hs[(j + 1) * gw + i + 1]!, d = hs[(j + 1) * gw + i]!;
      const code = (a > level ? 1 : 0) | (b > level ? 2 : 0) | (c2 > level ? 4 : 0) | (d > level ? 8 : 0);
      if (code === 0 || code === 15) continue;
      // where the level crosses each side of the cell: top, right, bottom, left
      const x0 = i * G, z0 = j * G, f = (p: number, q: number) => ((level - p) / (q - p)) * G;
      const T: [number, number] = [x0 + f(a, b), z0], R: [number, number] = [x0 + G, z0 + f(b, c2)], B: [number, number] = [x0 + f(d, c2), z0 + G], L: [number, number] = [x0, z0 + f(a, d)];
      const seg = (p: [number, number], q: [number, number]) => { path.moveTo(p[0], p[1]); path.lineTo(q[0], q[1]); };
      if (code === 1 || code === 14) seg(L, T);
      else if (code === 2 || code === 13) seg(T, R);
      else if (code === 4 || code === 11) seg(R, B);
      else if (code === 8 || code === 7) seg(B, L);
      else if (code === 3 || code === 12) seg(L, R);
      else if (code === 6 || code === 9) seg(T, B);
      else if (code === 5) { seg(L, T); seg(R, B); }
      else { seg(T, R); seg(B, L); }
    }
  }
  mapContours = { thin, thick };
  drawLinework = mapLinework();
  mapBackdrop = c;
}
const PLACE_COLOR: Record<string, string> = { complete: "#4e9a5a", open: "#e08a2b", near: "#9a948c", fog: "#6f6b66" };
function drawMap(cv: HTMLCanvasElement, centre: [number, number] | null, scale: number, mode: "mini" | "near" | "all" = "mini", ratio = 1) {
  const all = mode === "all"; // the whole land at once: no small print, it would pile up
  if (!mapBackdrop) return;
  const x2 = cv.getContext("2d")!;
  x2.setTransform(ratio, 0, 0, ratio, 0, 0);
  const W = cv.width / ratio, H = cv.height / ratio;
  // names are collected and written at the end, the important ones first, so that none sits on another
  const tags: { t: string; x: number; y: number; font: string; fill: string; first: boolean; point?:MapPoint }[] = [];
  // world → screen conversion
  const ox = centre ? W / 2 - (centre[0] + MW / 2) * scale : (W - MW * scale) / 2;
  const oz = centre ? H / 2 - (centre[1] + MD / 2) * scale : (H - MD * scale) / 2;
  const px = (x: number) => ox + (x + MW / 2) * scale, pz = (z: number) => oz + (z + MD / 2) * scale;
  x2.fillStyle = "#cfd8c4"; x2.fillRect(0, 0, W, H);
  x2.drawImage(mapBackdrop, ox, oz, MW * scale, MD * scale);
  if (mode!=="mini") {
    hits.length=0;
    x2.fillStyle="rgba(238,232,193,.47)"; x2.fillRect(0,0,W,H);
  }
  // contour lines, drawn as lines so the shape of the land stays sharp however close the map is
  if (mapContours && mode !== "mini") {
    x2.save();
    x2.translate(ox, oz); x2.scale(scale, scale);
    x2.strokeStyle = "rgba(67,63,38,.22)"; x2.lineWidth = 0.8 / scale; x2.stroke(mapContours.thin);
    x2.strokeStyle = "rgba(67,63,38,.35)"; x2.lineWidth = 1.4 / scale; x2.stroke(mapContours.thick);
    x2.restore();
  }
  const mini = mode === "mini";
  const compact = !mini && cv.clientWidth < 565;
  x2.lineCap="round"; x2.lineJoin="round";
  drawLinework(x2, scale, px(0), pz(0), W, H, mini);
  if (!mini) {
    for (const [x,z] of summits) {
      const cx = px(x), cy = pz(z), size = compact ? 11 : 7;
      x2.beginPath();
      x2.moveTo(cx,cy-size);
      x2.lineTo(cx+size,cy+size*.7);
      x2.lineTo(cx-size,cy+size*.7);
      x2.closePath();
      x2.lineWidth = 2;
      x2.strokeStyle = "#fff6dc"; x2.stroke();
      x2.fillStyle = "#554a3a"; x2.fill();
      x2.beginPath(); x2.moveTo(cx,cy-size*.65);
      x2.lineTo(cx,cy+size*.48); x2.lineTo(cx-size*.74,cy+size*.48);
      x2.fillStyle = "#e9c998"; x2.fill();
    }
    if(!all) for (const [name,x,z] of [["Gualba",125,85],["Riells",95,-95],["Sant Marçal",-262,-236],["Pla de la Calma",-430,0]] as const)
      if (chart.seen(x,z)) tags.push({t:name,x:px(x),y:pz(z)-14,font:"italic 600 15px Georgia, serif",fill:"#313e31",first:true});
  }
  x2.drawImage(chart.clouds(), ox, oz, MW * scale, MD * scale);
  for (const {anchor, group} of villagesBuilt.value) {
    if (mini || scale > .9) for (const site of group) {
      const x = px(site.x), z = pz(site.z);
      if (x < -15 || z < -15 || x > W+15 || z > H+15) continue;
      const [a,b] = footprint(site.bp, site.s || undefined);
      const w = Math.max(1.65,a*scale), h = Math.max(1.65,b*scale);
      x2.save(); x2.translate(x,z); x2.rotate(-site.rot);
      x2.fillStyle="#a44d30"; x2.strokeStyle="#fff1d2"; x2.lineWidth=1;
      x2.fillRect(-w,-h,2*w,2*h); x2.strokeRect(-w,-h,2*w,2*h);
      x2.restore();
    }
    if (mini) {
      const x = px(anchor.x), z = pz(anchor.z)-13;
      x2.font="bold 20px system-ui"; x2.textAlign="center"; x2.lineWidth=3;
      x2.strokeStyle="#263831"; x2.fillStyle="#ffdea0";
      x2.strokeText("⌂",x,z); x2.fillText("⌂",x,z);
    }
  }
  const glyphs:Record<string,string>={ Estacions:"▣", Curses:"⚑", Coves:"◒", Refugis:"⌂", Aigua:"≈", Poblats:"●" };
  const displayPoints = mini ? [] : points.value;
  for (const item of displayPoints) {
    const x=px(item.x),anchorY=pz(item.z);
    const chosen=item.id===pointCard.value?.id;
    const visitedHere=item.trip && visited.value.has(item.trip.zone);
    const home = item.kind === "Poblat propi";
    const major=home || item.trip || item.find;
    if (!major && !chosen) {
      if(all && !(item.kind==="Estacions" && item.id.startsWith("rail-outer"))) continue;
      if (scale<.89 && (item.kind==="Poblats" || item.kind==="Coves")) continue;
    }
    if (x < -5 || anchorY < -5 || x>W+5 || anchorY>H+5) continue;
    const rad=compact ? (major?19:12) : (major?10:7);
    // Keep the house and the player arrow readable at the same location.
    // The stem points at the building, which remains the actual destination.
    let y = anchorY;
    if (home && Math.hypot(x-px(player.x),y-pz(player.z)) < rad+12) {
      y = pz(player.z) + (pz(player.z) < 2*rad+18 ? 1 : -1)*(rad+15);
      x2.beginPath(); x2.moveTo(x,anchorY); x2.lineTo(x,y);
      x2.strokeStyle="#fff7e2"; x2.lineWidth=4; x2.stroke();
      x2.strokeStyle="#883c25"; x2.lineWidth=2; x2.stroke();
    }
    hits.push({x,y,w:rad+6,h:rad+6,point:item});
    x2.fillStyle=home?"#883c25":visitedHere?"#215f4c":major?"#63381d":item.kind==="Aigua"?"#125775":"#253e39";
    x2.beginPath(); x2.arc(x,y,rad,0,Math.PI*2);x2.fill();
    x2.strokeStyle=chosen?"#ffbb4a":"#fff7e2";x2.lineWidth=chosen?3:1.25;x2.stroke();
    x2.font="bold "+(compact?rad+3:major?12:10)+"px system-ui, sans-serif";x2.textAlign="center";
    x2.fillStyle=major?"#ffdc87":"#fff9e6";
    x2.fillText(home?"⌂":visitedHere?"✓":item.find?"★":major?"◆":glyphs[item.kind]||"•",x,y+(compact?7:3.6));
    if(major || chosen || (!all && item.kind!=="Coves")) {
      const t=major && item.topic ? item.topic : item.title;
      tags.push({t,x,y:y-rad-6,font:compact ? (major?"bold 27px system-ui":"600 23px system-ui") : major?"bold 15px system-ui, sans-serif":"600 12px system-ui, sans-serif",fill:major?"#342716":"#153029",first:!!major,point:item});
    }
  }
  if (mini) {
    for (const l of PLACES) {
      if (!chart.seen(l.pos[0], l.pos[1])) continue;
      if (placeState.value[l.id]!=="open" && placeState.value[l.id]!=="complete") continue;
      x2.fillStyle=PLACE_COLOR[placeState.value[l.id]!]!;
      x2.beginPath(); x2.arc(px(l.pos[0]),pz(l.pos[1]),4,0,7); x2.fill();
    }
    for (const st of stations) {
      if (!chart.seen(st.x, st.z)) continue;
      x2.fillStyle="#203530";x2.fillRect(px(st.x)-4,pz(st.z)-4,8,8);
    }
    for (const c of courses()) {
      const g=c.gates[0]!;
      if (!chart.seen(g.x, g.z)) continue;
      x2.fillStyle="#a3402b"; x2.fillRect(px(g.x),pz(g.z)-5,6,6);
    }
  }
  if (race) {
    const g = race.c.gates[race.next];
    if (g) { x2.strokeStyle = "#ff8a3d"; x2.lineWidth = 3; x2.beginPath(); x2.arc(px(g.x), pz(g.z), 7 + Math.sin(time * 6) * 2, 0, 7); x2.stroke(); }
  }
  // friends
  if (hide) { x2.strokeStyle = "#dcb84c"; x2.lineWidth = 2; x2.setLineDash([6, 5]); x2.beginPath(); x2.arc(px(hide.x), pz(hide.z), HIDE_AREA * scale, 0, 7); x2.stroke(); x2.setLineDash([]); }
  for (const [id, v] of visibleFriends) {
    if (!v.p.group.visible || (hide && amSeeker() && !hide.found.has(id))) continue;
    x2.fillStyle = "#dcb84c"; x2.strokeStyle = "#16201a"; x2.lineWidth = 2;
    x2.beginPath(); x2.arc(px(v.x), pz(v.z), 6, 0, 7); x2.fill(); x2.stroke();
  }
  // the names: a big one that would sit on another moves up or down; a small one with no room is left out
  const taken: [number,number,number,number][] = mini ? [] :
    [[W-88,0,W,88],[px(player.x)-9,pz(player.z)-10,px(player.x)+9,pz(player.z)+10],
     ...hits.map(({x,y,w}):[number,number,number,number]=>[x-w+5,y-w+5,x+w-5,y+w-5])];
  x2.textAlign = "center";
  if (mode === "mini") tags.length = 0;
  for (const g of tags.sort((a, b) => Number(b.first) - Number(a.first))) {
    x2.font = g.font;
    const w = x2.measureText(g.t).width / 2 + 3, h = Number(/(\d+)px/.exec(g.font)![1]);
    if (g.x + w < 0 || g.x - w > W || g.y < 0 || g.y - h > H) continue;
    const free = (y: number) => y>h+3 && y<H-3 && g.x>=w && g.x+w<=W && !taken.some(([a, b, c, d]) => g.x - w < c && g.x + w > a && y - h < d && y + 3 > b);
    const y = (g.first ? [0, -h - 4, h + 4, -2 * h - 8, 2 * h + 8, -3 * h - 12, 3 * h + 12] : [0, h + 3]).map((d) => g.y + d).find(free);
    if (y === undefined) continue;
    taken.push([g.x-w,y-h,g.x+w,y+3]);
    if(g.point) hits.push({point:g.point,x:g.x,y:y-h/2,w,h:h*.65});
    x2.lineWidth = g.first ? 5 : 3; x2.strokeStyle = "rgba(255,253,248,0.9)"; x2.lineJoin = "round";
    x2.strokeText(g.t, g.x, y);
    x2.fillStyle = g.fill; x2.fillText(g.t, g.x, y);
  }
  if (guide.value) {
    const tx = px(guide.value.x), tz = pz(guide.value.z);
    const bearing = Math.atan2(tz - pz(player.z), tx - px(player.x));
    const dist = Math.min(83, Math.hypot(tz - pz(player.z), tx - px(player.x)));
    const gx = mode === "mini" ? px(player.x) + Math.cos(bearing) * dist : tx;
    const gz = mode === "mini" ? pz(player.z) + Math.sin(bearing) * dist : tz;
    x2.fillStyle = "#ffca62"; x2.strokeStyle = "#402515"; x2.lineWidth = 2.5;
    x2.beginPath(); x2.moveTo(gx, gz - 11); x2.lineTo(gx + 8, gz); x2.lineTo(gx, gz + 11); x2.lineTo(gx - 8, gz); x2.closePath(); x2.fill(); x2.stroke();
  }
  // you
  x2.save(); x2.translate(px(player.x), pz(player.z)); x2.rotate(-player.dir + Math.PI);
  x2.fillStyle = "#c94f3d"; x2.strokeStyle = "#fff"; x2.lineWidth = 2;
  x2.beginPath(); x2.moveTo(0, -9); x2.lineTo(6, 7); x2.lineTo(0, 3); x2.lineTo(-6, 7); x2.closePath(); x2.fill(); x2.stroke();
  x2.restore();
  x2.save();
  x2.translate(mini?W/2:W-45,mini?19:45);
  x2.fillStyle="rgba(22,46,41,.88)";
  x2.beginPath(); x2.arc(0,0,mini?12:35,0,7);x2.fill();
  x2.textAlign="center";x2.font="700 13px system-ui";x2.fillStyle="#fff6d8";
  x2.fillText("N",0,mini?4:-18);
  if (!mini) {
    x2.fillText("E",25,5);x2.fillText("S",0,30);x2.fillText("O",-25,5);
    for(const colour of ["#e8a84e","#faf1d5"]) {
      x2.fillStyle=colour;x2.beginPath();x2.moveTo(0,-16);x2.lineTo(-5,3);x2.lineTo(0,0);x2.lineTo(5,3);x2.fill();x2.rotate(Math.PI);
    }
  }
  x2.restore();
}
let lastMap = 0;
// the game has a single style, the realistic one (the low-poly and painterly styles were removed)
let realistic: Realistic | null = null;
const farmCover = new FarmOcclusion();
const farmCamera = farmViews(PLACES);
const occlusion = { height: 0, terrain: undefined as TerrainCover | undefined, shadows: new ShadowFootprint(), depth: undefined as ForestDepth | undefined };
let realForest: import("~/lib/game/realTrees").RealForest | null = null;
let realRocks: import("~/lib/game/realRocks").RealRocks | null = null;
let rocksQueued: Promise<void> | null = null;
let warmup: ReturnType<typeof geometryWarmup> | undefined;
let postProcess: import("~/lib/game/postProcess").PostProcess | null = null;
let tracks: ReturnType<typeof snowTracks> | null = null;
let grass: import("~/lib/game/grass").Grass | null = null;
let forestFloor: import("~/lib/game/forestFloor").ForestFloor | null = null;
const sunInView = new THREE.Vector3();
let animateRealistic: ((t: number) => void) | null = null;
// applied through a queue: if it is requested twice in a row, textures and forest are not loaded twice
let styleQueued: Promise<void> = Promise.resolve();
// The initial traversal includes the player and saved shelters. For a new
// visitor or a change of clothes, leave the rest of the world untouched.
function styleMeshes(root: THREE.Object3D) {
  if (!realistic) return;
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (o.userData.chunk || !m.isMesh || !m.material || Array.isArray(m.material)) return;
    const orig = (m.userData.originalMat ||= m.material) as THREE.MeshStandardMaterial;
    if (!(orig as THREE.Material).visible) return;
    const kind = m.userData.kind as string | undefined;
    m.material = kind === "crown" ? realisticCrown(orig) : (kind && realistic!.materials[kind]) || orig;
    // The map has consumed the palette. Drop it before the first GPU
    // upload, only after the PBR material has loaded successfully.
    if (loading.value && kind === "ground" && m.material === realistic!.materials.ground) m.geometry.deleteAttribute("color");
  });
}
async function prepareWorld(textures: Promise<Realistic>) {
  realistic = await textures;
  if (!renderer) return;
  looseWood.surface(realistic.materials.oldBark);
  loadProgress.value = 60;
  animateRealistic = animateRealisticFn;
  if (!realForest && world) {
    say("Fent créixer el bosc…");
    const { createRealForest } = await import("~/lib/game/realTrees");
    if (!renderer) return;
    const forest = await createRealForest(world.forests, currentSeason(), renderer, hiddenForest, realistic.materials.trunk as THREE.MeshStandardMaterial);
    if (!renderer) { forest.dispose(); return; }
    realForest = forest;
    if (loading.value) loadProgress.value = 68;
    scene.add(realForest.group);
    notice.value = "";
  }
  // the scanned rocks (the heaviest download) don't hold the game back: they appear when they arrive, with their
  // shaders already prepared so they don't cause a stutter
  if (!rocksQueued && world) {
    rocksQueued = (async () => {
      const { createRealRocks } = await import("~/lib/game/realRocks");
      const rocks = await createRealRocks(world!.rocks);
      if (!scene || !renderer) return; // left meanwhile
      scene.add(rocks.group);
      rocks.update(player.x, player.z);
      rocks.group.visible = false;
      try { await renderer.compileAsync(rocks.group, camera, scene); } catch { /* they compile on first sight instead */ }
      if (!scene) return;
      rocks.group.visible = true;
      realRocks = rocks;
    })().catch(() => {});
  }
  if (realRocks) realRocks.group.visible = true;
  if (!postProcess && renderer && canvasEl.value) {
    const { createPostProcess } = await import("~/lib/game/postProcess");
    if (!renderer || !canvasEl.value) return;
    let preview;
    if (import.meta.dev && temporalLab.value) {
      const { TemporalPreview } = await import("~/lib/game/temporalPreview");
      if (!renderer || !scene || !canvasEl.value) return;
      preview = new TemporalPreview(scene, camera, () => character?.group, fauna);
      if (new URLSearchParams(location.search).get("msaa") === "4") preview.samples = 4;
    }
    postProcess = createPostProcess(renderer, scene, camera, canvasEl.value.clientWidth, canvasEl.value.clientHeight, preview);
    const { createGrass } = await import("~/lib/game/grass");
    if (!renderer) return;
    grass = createGrass(currentSeason());
    grass.clear(plots);
    scene.add(grass.mesh);
  }
  if (!forestFloor && world) {
    const { createForestFloor } = await import("~/lib/game/forestFloor");
    const floor = await createForestFloor(currentSeason());
    if (!renderer) { floor.dispose(); return; }
    forestFloor = floor;
    forestFloor.clear(plots);
    // Scanned understory arrives after scene compilation has started.
    // Prepare each new batch with the same environment, lighting and
    // render target as the main view, without delaying the loading screen.
    forestFloor.group.addEventListener("childadded", ({ child }) => {
      if (child instanceof THREE.InstancedMesh) {
        void postProcess?.prepare(child, () => loading.value || editor.value)
          .catch(() => { /* first draw will prepare it */ });
      }
    });
    scene.add(forestFloor.group);
  }
  if (forestFloor) forestFloor.group.visible = true;
  if (grass) grass.mesh.visible = true;
  if (realForest) realForest.group.visible = true;
  world?.group.traverse((o) => { if (o.userData.forest) o.visible = false; });
  styleMeshes(scene);
  scene.background = realistic!.sky;
  scene.environment = realistic!.sky;
  // distance fog: far mountains turn bluish and read as big and far away
  scene.fog = new THREE.Fog("#b8cadd", 140, 950);
  scene.backgroundIntensity = 1;
  if (renderer) renderer.toneMappingExposure = 0.86;
  updateSky(true); // the time of day on top
  const buildings = mergeStatic(world.group);
  landscapeRanges(buildings, occlusion);
  occlusion.depth?.addBuildings(buildings, () => !!world?.group.visible);
  governor ||= createGovernor(startLevel(), setQuality);
}
// ---------- quality: what the device can draw smoothly ----------
let governor: ReturnType<typeof createGovernor> | null = null;
let quality: Quality = QUALITIES[0]!;
let frameCount = 0;
const canPackHDR = ref(false);
const temporalLab = ref(false);
const graphics = ref<"auto" | "high" | "compact" | "lite" | "temporal">("auto");
function checkSceneColor() {
  canPackHDR.value = !!renderer && supportsCompactHDR(renderer.getContext());
  if (!canPackHDR.value && graphics.value === "compact") graphics.value = "high";
}
function startLevel() {
  if (graphics.value === "high" || graphics.value === "compact" || graphics.value === "temporal") return 0;
  if (graphics.value === "lite") return 4;
  if (touch.value) return 2;
  return (navigator.hardwareConcurrency || 8) <= 4 ? 1 : 0;
}
const useHD = () => startLevel() < 2;
function changeGraphics() {
  governor?.set(startLevel());
  if (temporalLab.value) return;
  try { localStorage.setItem("game-graphics", graphics.value); } catch { /* session only */ }
  if (graphics.value === "compact") {
    say("HDR compacte · Resolució alta amb menys precisió de color. Recarrega per actualitzar les textures.");
    return;
  }
  say("Gràfics ajustats. La resolució de les textures canviarà quan tornis a carregar la pàgina.");
}
function setQuality(level: number) {
  quality = QUALITIES[level]!;
  if (!renderer || !world) return;
  const pixels = Math.min(quality.pixels, window.devicePixelRatio);
  // Three resets the canvas even if the pixel ratio has not changed.
  if (renderer.getPixelRatio() !== pixels) renderer.setPixelRatio(pixels);
  postProcess?.quality(pixels, quality.samples, quality.bloom, canPackHDR.value && graphics.value === "compact", graphics.value === "temporal");
  grass?.density(quality.grass);
  forestFloor?.density(quality.grass);
  if (skyInside) lightRoom?.(sky.sun, sky.dusk, cloudCover, quality.bloom);
  realForest?.reach(quality.trees);
  const shadow = world.sun.shadow;
  const reach = quality.shadow >= 2048 ? 29 : 21;
  Object.assign(shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach });
  shadow.camera.updateProjectionMatrix();
  setSunShadow(shadow, quality.shadow, renderer);
  renderer.shadowMap.autoUpdate = false; // the loop asks for the shadows every few frames
  renderer.shadowMap.needsUpdate = true;
  onResize();
}
const nearby = ref("");
// Montseny food, each in its season: strawberry-tree fruit (autumn and winter), chestnuts and hazelnuts
// (autumn), blackberries (summer), wild strawberries (spring and summer) and mushrooms (mostly autumn).
// No hunting: animals are fed, not eaten.
type Food = "mushroom" | "strawberryTree" | "chestnut" | "blackberry" | "strawberry" | "hazelnut";
type PickupType = "branch" | "stone" | "trunk" | Food;
type Dish = Food | "roastedChestnuts" | "trout" | "grilledTrout" | "bread" | "honey" | "sorbet" | "pips"; // everything you can eat
const FOODS: Food[] = ["mushroom", "strawberryTree", "chestnut", "blackberry", "strawberry", "hazelnut"];
const canPick = ref<null | PickupType>(null);
const pantry = reactive<Record<Dish, number>>({ mushroom: 0, strawberryTree: 0, chestnut: 0, blackberry: 0, strawberry: 0, hazelnut: 0, roastedChestnuts: 0, trout: 0, grilledTrout: 0, bread: 0, honey: 0, sorbet: 0, pips: 0 });
const FOOD_NAME: Record<Dish, [string, string]> = {
  mushroom: ["Bolet", "Bolets"], strawberryTree: ["Cirera d'arboç", "Cireres d'arboç"], chestnut: ["Castanya", "Castanyes"],
  blackberry: ["Mora", "Mores"], strawberry: ["Maduixa de bosc", "Maduixes de bosc"], hazelnut: ["Avellana", "Avellanes"],
  roastedChestnuts: ["Castanya torrada", "Castanyes torrades"],
  sorbet: ["Sorbet de maduixa","Sorbets de maduixa"],
  pips: ["Grapat de pipes", "Grapats de pipes"],
  honey: ["Pot de mel","Pots de mel"],
  bread: ["Pa de pagès", "Pans de pagès"],
  trout: ["Truita", "Truites"], grilledTrout: ["Truita a la brasa", "Truites a la brasa"],
};
const PICKUP_NAME: Record<PickupType, string> = {
  branch: "Una branca.", stone: "Una pedra.", trunk: "Un tronc.", mushroom: "Un bolet.", strawberryTree: "Cireres d'arboç.", chestnut: "Castanyes.",
  blackberry: "Mores.", strawberry: "Maduixes de bosc.", hazelnut: "Avellanes.",
};
// which foods show up in each season (and how often)
const SEASON: Record<string, [Food, number][]> = {
  spring: [["strawberry", 0.14], ["mushroom", 0.05]],
  summer: [["blackberry", 0.16], ["strawberry", 0.08], ["hazelnut", 0.05]],
  autumn: [["chestnut", 0.14], ["mushroom", 0.14], ["strawberryTree", 0.08], ["hazelnut", 0.07], ["blackberry", 0.04]],
  winter: [["strawberryTree", 0.14], ["mushroom", 0.05], ["chestnut", 0.03]],
};
const ALL_FOODS: Dish[] = [...FOODS, "roastedChestnuts", "trout", "grilledTrout", "bread", "honey", "sorbet", "pips"];
const SEASON_NOTE: Record<Dish, string> = {
  mushroom: "Surten sobretot a la tardor, sota els arbres.", strawberryTree: "Les cireres d'arboç maduren a la tardor i a l'hivern.",
  chestnut: "Cauen a la tardor, sota els arbres.", blackberry: "Les mores surten a l'estiu, a les bardisses.",
  strawberry: "A la primavera i a l'estiu, als prats.", hazelnut: "Al final de l'estiu i a la tardor, sota els arbres.",
  roastedChestnuts: "Torra les castanyes al foc de casa, d'un refugi o d'una foguera.",
  sorbet: "Barreja dues maduixes i un pot de mel a la gelera del poblat.",
  pips: "Cull els gira-sols quan estiguin florits. Si veus dos pots al rusc, recull primer la mel.",
  honey: "Recull-la al rusc quan vegis el pot al costat de l’entrada.",
  bread: "Cou dues mesures de blat al foc o fes una fornada al forn de pa.",
  trout: "Es pesquen als rius amb una canya (P).", grilledTrout: "Cou les truites al foc de casa, d'un refugi o d'una foguera.",
};
const foodList = computed(() => (Object.keys(pantry) as Dish[]).filter((k) => pantry[k] > 0).map((k) => `${FOOD_NAME[k][pantry[k] === 1 ? 0 : 1]} ${pantry[k]}`).join(" · "));
// pickups: fallen branches and loose stones, lying on the ground
// A squirrel's cache replenishes each Monday, on the same calendar as
// the valley. Keep each slot separate so a save cannot duplicate food.
const gatheredWeek: number[] = chestnut.nuts.map(() => -1);
const groveWeek = () => Math.floor((Date.parse(editorialDay(new Date())) / 86400000 + 3) / 7);
type Pickup = { picked?: boolean; grove?: number; m: THREE.Object3D; kind: PickupType; x: number; z: number; flies?: number; y0?: number };
const pickups: Pickup[] = [];
let butterflies: ReturnType<typeof berryWings> | undefined;
let nearestPickup: Pickup | null = null;
let crouchKey = 0; // crouch-to-pick-up animation
// chopping trees: hold E (or the button) next to a tree
const canChop = ref(false);
const chopping = ref(false);
const chopProgress = ref(0);
let axeRecovery = 0;
let chopPhase = 0; // where the axe is in its stroke (whole numbers count the strokes)
type WorldTree = { key: string; speciesKey: keyof World["forests"]; i: number; x: number; z: number; trunk: Solid; stump?: THREE.Object3D };
// Only chopped trees are saved. A visitor's house can temporarily cover a
// living tree or a stump without awarding timber or resetting regrowth.
const missingTrees = new Set<string>();
// Keep overhanging crowns out of a roofless room. This never enters the collision
// grid, the axe targets, or the user's saved list of cut trees.
let overheadRoom: Site | null = null, lowWall: Site | null = null;
const overheadTrees = new Set<string>();
const sectionTrees = new Set<string>();
const hiddenForest = {
  sections: sectionTrees,
  get size() { return missingTrees.size + overheadTrees.size; },
  has(key:string) { return missingTrees.has(key) || (overheadTrees.size > 0 && overheadTrees.has(key)); },
};
// Use the fixed centre of the aerial view. Dragging or rotating the plan
// must not make trees pop in and out, nor affect collisions or saved trees.
let sectionX = 0, sectionZ = 0, sectionAngle = 0, sectionRadius = 0;
function sectionPlotTrees() {
  const radius = siteOverview.value && placing.value && !ride ? blueprintById[placing.value].radius : 0;
  if (!radius && !sectionRadius) return;
  const x = player.x + siteOffset.x, z = player.z + siteOffset.y;
  if (radius === sectionRadius && Math.abs(azimuth-sectionAngle) < .12 &&
      Math.hypot(x-sectionX,z-sectionZ) < .8) return;
  sectionX = x; sectionZ = z; sectionAngle = azimuth; sectionRadius = radius;
  const previous = sectionTrees.size;
  sectionTrees.clear();
  if (radius) {
    const sx = Math.sin(azimuth), sz = Math.cos(azimuth);
    treeIndex?.near(x,z,radius+10,i => {
      const t = worldTrees[i]!;
      if (abovePlot(t.x-x,t.z-z,sx,sz,radius)) sectionTrees.add(t.key);
    });
  }
  if (previous || sectionTrees.size) {
    realForest?.refresh();
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
}
function clearOverheadView(editorRoom: Site | null) {
  if (editorRoom !== lowWall) {
    for (const p of lowWall?.s?.pieces ?? []) if (p.obj.userData.frontWall) p.obj.visible = true;
    for (const p of editorRoom?.s?.pieces ?? []) if (p.obj.userData.frontWall) p.obj.visible = false;
    lowWall = editorRoom;
  }
  // The cutaway lasts until the roof comes back. No camera-triggered
  // transparency or removal when the player walks through the woods.
  const room = editorRoom || (roofOf && blueprintById[roofOf.bp].home ? roofOf : null);
  if (room === overheadRoom) return;
  overheadRoom = room;
  const previous = overheadTrees.size;
  overheadTrees.clear();
  if (room) {
    const {w,d} = blueprintById[room.bp].home!;
    const area: Clearing[] = [[room.x,room.z,room.rot,w/2,d/2]];
    treeIndex?.near(room.x,room.z,Math.hypot(w/2,d/2)+8, i => {
      const t = worldTrees[i]!;
      if (cleared(t.x,t.z,area,t.speciesKey === "fir" ? 3.5 : 5)) overheadTrees.add(t.key);
    });
  }
  if (previous || overheadTrees.size) {
    realForest?.refresh();
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
}
const missingTrunks = new Set<Solid>();
let houseTrees = new Set<WorldTree>();
let worldTrees: WorldTree[] = [];
let nearestTree: WorldTree | null = null;
const fallen: { m: THREE.Object3D; t: number; dir: number }[] = [];
const barkMat = new THREE.MeshStandardMaterial({ color: "#6e5a48", roughness: 0.95 });
const stumpMat = new THREE.MeshStandardMaterial({ color: "#7d6650", roughness: 0.9 });
function prepareTrees() {
  worldTrees = [];
  for (const speciesKey of ["beech", "holmOak", "fir"] as const) {
    world.forests[speciesKey].forEach((m, i) => {
      const v = new THREE.Vector3().setFromMatrixPosition(m);
      worldTrees.push({ key: `${speciesKey}:${i}`, speciesKey, i, x: v.x, z: v.z, trunk: world.trunks[speciesKey][i]! });
    });
  }
  treeIndex = spatialIndex(worldTrees.length, (i) => worldTrees[i]!.x, (i) => worldTrees[i]!.z, 16);
  branchIndex = spatialIndex(world.trees.length, (i) => world.trees[i]![0], (i) => world.trees[i]![1], 16);
  rockIndex = spatialIndex(world.rocks.length, (i) => world.rocks[i]![0], (i) => world.rocks[i]![1], 16);
  for (const k of chopped.keys()) hideTree(k, false);
}
let treeIndex: SpatialIndex | null = null, branchIndex: SpatialIndex | null = null, rockIndex: SpatialIndex | null = null;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
function setTreeMissing(a: WorldTree, hidden: boolean) {
  woods.invalidate();
  if (hidden) {
    missingTrees.add(a.key);
    missingTrunks.add(a.trunk);
    removeSolid(a.trunk);
  } else {
    missingTrees.delete(a.key);
    if (missingTrunks.delete(a.trunk)) addSolid(a.trunk);
  }
  for (const o of world.group.children) {
    if (!(o instanceof THREE.InstancedMesh) || o.userData.speciesKey !== a.speciesKey) continue;
    o.setMatrixAt(a.i, hidden ? ZERO : world.forests[a.speciesKey][a.i]!);
    o.instanceMatrix.needsUpdate = true;
  }
}
function syncHouseTrees(foundations: Clearing[]) {
  const next = new Set<WorldTree>();
  for (const area of foundations) {
    const [x,z,,w,d] = area, boxes = [area];
    treeIndex?.near(x,z,Math.hypot(w,d)+1, i => {
      const a = worldTrees[i]!;
      if (cleared(a.x, a.z, boxes, a.trunk[2]+.25)) next.add(a);
    });
  }
  let changed = false;
  for (const a of houseTrees) if (!next.has(a)) {
    if (a.stump) a.stump.visible = true;
    if (!chopped.has(a.key)) { setTreeMissing(a, false); changed = true; }
  }
  for (const a of next) if (!houseTrees.has(a)) {
    if (a.stump) a.stump.visible = false;
    if (!missingTrees.has(a.key)) { setTreeMissing(a, true); changed = true; }
  }
  houseTrees = next;
  if (changed) {
    realForest?.refresh();
    if (renderer) renderer.shadowMap.needsUpdate = true;
  }
}
function hideTree(key: string, animated: boolean) {
  const a = worldTrees.find((x) => x.key === key);
  if (!a) return;
  const {speciesKey} = a;
  setTreeMissing(a, true);
  realForest?.refresh();
  const h = surfaceHeight(a.x, a.z);
  // stump
  const treeStump: THREE.Object3D = realRocks?.treeStump() ?? new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.45, 9), stumpMat);
  treeStump.position.set(a.x, h + (treeStump instanceof THREE.Mesh ? 0.2 : 0) + treeStump.position.y, a.z);
  treeStump.castShadow = true;
  a.stump = treeStump;
  treeStump.visible = !houseTrees.has(a);
  scene.add(treeStump);
  if (animated && startFall(a)) return;
  if (animated) {
    // the trunk falls away from you
    const g = new THREE.Group();
    const trunkHeight = speciesKey === "fir" ? 9 : speciesKey === "holmOak" ? 5 : 7.5;
    const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, trunkHeight, 9).translate(0, trunkHeight / 2, 0), barkMat);
    tr.castShadow = true;
    g.add(tr);
    g.position.set(a.x, h + 0.4, a.z);
    g.rotation.y = Math.atan2(a.x - player.x, a.z - player.z);
    scene.add(g);
    fallen.push({ m: g, t: 0, dir: 1 });
    const n = speciesKey === "holmOak" ? 2 : 3;
    logs.value += n; branches.value += 2;
  }
}
/* ---------- felling: chips, the shiver of the tree, the real tree falling, and the logs left on the ground ---------- */
// flying bits: wood chips and bark at each blow, leaves and dust when the tree hits the ground
const DEBRIS = 260;
let debris: { mesh: THREE.InstancedMesh; p: Float32Array; v: Float32Array; r: Float32Array; life: Float32Array; size: Float32Array; next: number } | null = null;
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpE = new THREE.Euler(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
function spawnDebris(x: number, y: number, z: number, n: number, o: { colors: string[]; speed: number; up: number; size: number; dir?: [number, number]; flat?: boolean }) {
  if (o.colors===GRASS_BITS) {
    // Powder drops quickly. Dry fragments should be small even up close.
    if (snowUnderfoot()) {
      o.colors=SNOW_BITS; o.flat=false; o.size*=.48; o.up*=.76; n=Math.ceil(n*1.6);
    } else o.size*=.43;
  }
  if (!debris) {
    const chips=new THREE.IcosahedronGeometry(.54,0);
    const v=chips.attributes.position!;
    for(let i=0;i<v.count;i++) {
      const x=v.getX(i),z=v.getZ(i);
      v.setXYZ(i,x,v.getY(i)+x*x*.6,z*(1+.72*x));
    }
    chips.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(chips, new THREE.MeshStandardMaterial({ roughness: 0.85 }), DEBRIS);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.castShadow = true; mesh.userData.noAO = true;
    for (let i = 0; i < DEBRIS; i++) { mesh.setMatrixAt(i, ZERO); mesh.setColorAt(i, new THREE.Color()); }
    scene.add(mesh);
    debris = { mesh, p: new Float32Array(DEBRIS * 3), v: new Float32Array(DEBRIS * 3), r: new Float32Array(DEBRIS * 3), life: new Float32Array(DEBRIS), size: new Float32Array(DEBRIS * 3), next: 0 };
  }
  debris.mesh.visible=true;
  const d = debris, col = new THREE.Color();
  for (let k = 0; k < n; k++) {
    const i = d.next; d.next = (d.next + 1) % DEBRIS;
    d.p[i * 3] = x + (Math.random() - 0.5) * 0.15; d.p[i * 3 + 1] = y + (Math.random() - 0.5) * 0.15; d.p[i * 3 + 2] = z + (Math.random() - 0.5) * 0.15;
    let vx = (Math.random() - 0.5) * 2, vz = (Math.random() - 0.5) * 2;
    if (o.dir) { vx = o.dir[0] + vx * 0.7; vz = o.dir[1] + vz * 0.7; }
    const sp = o.speed * (0.5 + Math.random() * 0.7);
    d.v[i * 3] = vx * sp; d.v[i * 3 + 1] = o.up * (0.5 + Math.random()); d.v[i * 3 + 2] = vz * sp;
    d.r[i * 3] = Math.random() * 6; d.r[i * 3 + 1] = Math.random() * 6; d.r[i * 3 + 2] = Math.random() * 6;
    const sz = o.size * (0.6 + Math.random() * 0.8);
    d.size[i * 3] = sz; d.size[i * 3 + 1] = o.flat ? sz * 0.15 : sz * 0.35; d.size[i * 3 + 2] = sz * (o.flat ? 0.8 : 0.55);
    d.life[i] = o.colors===SNOW_BITS ? .42+Math.random()*.38 : 1.4+Math.random()*1.2;
    d.mesh.setColorAt(i, col.set(o.colors[Math.floor(Math.random() * o.colors.length)]!).multiplyScalar(0.85 + Math.random() * 0.3));
  }
  d.mesh.instanceColor!.needsUpdate = true;
}
function updateDebris(dt: number) {
  if (!debris) return;
  const d = debris;
  if (!d.mesh.visible) return;
  let alive=false;
  for (let i = 0; i < DEBRIS; i++) {
    if (d.life[i]! <= 0) continue;
    d.life[i]! -= dt;
    if (d.life[i]!>0) alive=true;
    const leafy = d.size[i * 3 + 1]! < d.size[i * 3]! * 0.2; // leaves flutter down slowly
    d.v[i * 3 + 1]! -= (leafy ? 3 : 14) * dt;
    if (leafy) { d.v[i * 3 + 1] = Math.max(d.v[i * 3 + 1]!, -1.2); d.v[i * 3]! += Math.sin(time * 5 + i) * dt * 2; }
    let px = d.p[i * 3]! + d.v[i * 3]! * dt, py = d.p[i * 3 + 1]! + d.v[i * 3 + 1]! * dt, pz = d.p[i * 3 + 2]! + d.v[i * 3 + 2]! * dt;
    const g = heightAt(px, pz) + 0.02;
    if (py < g) { py = g; d.v[i * 3 + 1] = Math.abs(d.v[i * 3 + 1]!) * 0.2; d.v[i * 3]! *= 0.5; d.v[i * 3 + 2]! *= 0.5; d.r[i * 3]! *= 0.6; }
    else { d.r[i * 3]! += dt * 9; d.r[i * 3 + 2]! += dt * 7; }
    d.p[i * 3] = px; d.p[i * 3 + 1] = py; d.p[i * 3 + 2] = pz;
    const fade = Math.min(1, d.life[i]! / 0.4);
    tmpQ.setFromEuler(tmpE.set(d.r[i * 3]!, d.r[i * 3 + 1]!, d.r[i * 3 + 2]!));
    tmpS.set(d.size[i * 3]! * fade, d.size[i * 3 + 1]! * fade, d.size[i * 3 + 2]! * fade);
    d.mesh.setMatrixAt(i, d.life[i]! > 0 ? tmpM.compose(tmpP.set(px, py, pz), tmpQ, tmpS) : ZERO);
  }
  d.mesh.visible=alive;
  d.mesh.instanceMatrix.needsUpdate = true;
}
let camShake = 0;
// the system (species model and placement) of a tree in the real forest
const systemOf = (a: WorldTree) => realForest?.systems.find((x) => x.speciesKey === a.speciesKey && x.variant === a.i % 2) || null;
const trunkRadiusCache: Record<string, number> = {};
function trunkRadius(a: WorldTree): number {
  const s = systemOf(a);
  if (!s) return 0.3;
  const scl = s.base.elements[0]!;
  const model = a.speciesKey + s.variant;
  if (trunkRadiusCache[model] === undefined) {
    // the trunk's radius at chest height, measured on the model itself
    const pos = s.t.branchesMesh.geometry.attributes.position as THREE.BufferAttribute;
    const ds: number[] = [];
    for (let i = 0; i < pos.count; i++) { const y = pos.getY(i) * scl; if (y > 0.5 && y < 1.1) ds.push(Math.hypot(pos.getX(i), pos.getZ(i)) * scl); }
    ds.sort((p, q) => p - q);
    trunkRadiusCache[model] = ds.length ? ds[Math.floor(ds.length * 0.6)]! : 0.3;
  }
  const m = s.items[a.i]!.elements;
  return trunkRadiusCache[model]! * Math.hypot(m[0]!, m[1]!, m[2]!);
}
// the tree shivers with each blow (the instance is tilted for a moment around its foot)
let shiver: { a: WorldTree; t: number; orig: THREE.Matrix4; axis: THREE.Vector3 } | null = null;
function updateShiver(dt: number) {
  if (!shiver) return;
  const s = systemOf(shiver.a);
  if (!s) { shiver = null; return; }
  shiver.t += dt;
  const k = 1 - shiver.t / 0.5;
  if (k <= 0 || missingTrees.has(shiver.a.key)) {
    s.items[shiver.a.i]!.copy(shiver.orig);
    realForest?.refresh(shiver.a);
    shiver = null;
    return;
  }
  const foot = new THREE.Vector3().setFromMatrixPosition(shiver.orig);
  const rot = new THREE.Matrix4().makeRotationAxis(shiver.axis, Math.sin(shiver.t * 34) * 0.022 * k);
  s.items[shiver.a.i]!.copy(new THREE.Matrix4().makeTranslation(foot.x, foot.y, foot.z).multiply(rot).multiply(new THREE.Matrix4().makeTranslation(-foot.x, -foot.y, -foot.z)).multiply(shiver.orig));
  realForest?.refresh(shiver.a);
}
// the notch the axe opens in the trunk, bigger with each blow
let notch: THREE.Mesh | null = null;
function removeNotch() { if (notch) { scene.remove(notch); notch.geometry.dispose(); notch = null; } }
function axeStrike(a: WorldTree) {
  const r = trunkRadius(a);
  const dx = player.x - a.x, dz = player.z - a.z, dd = Math.hypot(dx, dz) || 1;
  const nx = dx / dd, nz = dz / dd, y = surfaceHeight(a.x, a.z) + 0.95; // where the blade meets the trunk
  const hx = a.x + nx * r * 0.95, hz = a.z + nz * r * 0.95;
  const strikes = a.speciesKey === "holmOak" ? 3 : 4;
  chopProgress.value = Math.min(1, chopProgress.value + 1 / strikes + 0.001);
  // chips of pale wood and bark burst out towards you and to the side
  spawnDebris(hx, y, hz, 14, { colors: ["#e6cb9c", "#d9b886", "#c9a46c", "#6b5444"], speed: 2.6, up: 3.2, size: 0.07, dir: [nx - nz * 0.6, nz + nx * 0.6] });
  // the notch
  if (!notch) {
    notch = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 3, 1).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#dcc08e", roughness: 0.9 }));
    notch.castShadow = false;
    scene.add(notch);
  }
  const k = chopProgress.value;
  notch.position.set(a.x + nx * r * 0.82, y, a.z + nz * r * 0.82);
  notch.rotation.set(0, Math.atan2(nx, nz) + Math.PI / 2, 0);
  notch.scale.set(r * 0.5 * k, 0.16 + 0.1 * k, 0.12 + 0.1 * k);
  // the tree shivers, the camera jolts a little and you hear a dull "chock"
  const s = systemOf(a);
  if (s && !shiver) shiver = { a, t: 0, orig: s.items[a.i]!.clone(), axis: new THREE.Vector3(nz, 0, -nx) };
  else if (shiver) shiver.t = 0;
  if (!reduced) camShake = Math.max(camShake, .024);
  if (sound.value && soundModule) { void soundModule.noise(-12, 0.05); void soundModule.to(210 - k * 50, "triangle", -14, 0.08); }
}
// the real tree, cloned from its model, falls away from you around its foot: slow at first, then faster,
// it hits the ground and bounces; once it settles it breaks into logs and branches you pick up
type Falling = { a: WorldTree; pivot: THREE.Group; tilt: THREE.Group; yaw: number; len: number; limit: number; canopy: THREE.Mesh; trunk: THREE.Mesh; th: number; om: number; hit: number; rest: number; gone: number };
const fallings: Falling[] = [];
function startFall(a: WorldTree): boolean {
  const s = systemOf(a);
  if (!s) return false;
  const h = surfaceHeight(a.x, a.z);
  const pivot = new THREE.Group(), tilt = new THREE.Group();
  const yaw = Math.atan2(a.x - player.x, a.z - player.z);
  pivot.position.set(a.x, h + 0.55, a.z);
  pivot.rotation.y = yaw;
  // The generator constructor would add a second, default tree on clone.
  // Keep the exact branch mesh and canopy which were standing here.
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(s.t.branchesMesh.geometry, s.t.branchesMesh.material);
  const canopy = new THREE.Mesh(s.t.leavesMesh.geometry, s.t.leavesMesh.material);
  tree.add(trunk, canopy);
  // the tree's own turn and size from its place in the forest, without the position
  const m = (shiver?.a === a ? shiver.orig : s.items[a.i]!).clone();
  m.setPosition(0, m.elements[13]! - pivot.position.y, 0);
  // the instance's own turn is about the world, while the pivot is already turned by `yaw`: undo that
  tree.matrixAutoUpdate = false;
  tree.matrix.copy(new THREE.Matrix4().makeRotationY(-yaw).multiply(m).multiply(s.base));
  tree.traverse((o) => { o.castShadow = true; o.receiveShadow = true; });
  tilt.add(tree); pivot.add(tilt); scene.add(pivot);
  pivot.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tree);
  const len = Math.max(3, box.max.y - box.min.y || 8);
  // Test along the stem, not just at a single point below its tip.
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  let limit = Math.PI * .72;
  for (let j = 2; j <= 12; j++) {
    const d = len * j / 13;
    const floor = surfaceHeight(a.x + fx*d, a.z + fz*d);
    const clearance = j < 6 ? .14 : len * .085;
    limit = Math.min(limit, Math.PI/2 - Math.atan2(floor + clearance - pivot.position.y, d));
  }
  fallings.push({ a, pivot, tilt, yaw, len, limit: Math.max(.22,limit), canopy, trunk,
    th: 0, om: .26, hit: 0, rest: 0, gone: 0 });
  if (sound.value && soundModule) void soundModule.noise(-20, 1.1); // the creak and rush of the falling crown
  return true;
}
function updateFallings(dt: number) {
  for (let i = fallings.length - 1; i >= 0; i--) {
    const f = fallings[i]!;
    const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
    const ground = f.limit;
    // The moving crown outruns its shadow on alternate frames. Follow the
    // fall, bounce and split on the high profiles, then resume normal updates.
    // Lighter profiles retain their frame budget.
    if (renderer && !inside.value && quality.shadowEvery === 2 && (f.rest < .35 || f.gone > 0)) {
      renderer.shadowMap.needsUpdate = true;
    }
    if (f.gone > 0) {
      f.gone += dt;
      // Leaves fold down first, then the felled stem settles into the
      // split logs in place. Its length stays constant through impact.
      const k = THREE.MathUtils.smoothstep(f.gone, 0, .54);
      f.canopy.scale.x = f.canopy.scale.z = Math.max(.001, 1-k);
      f.canopy.visible = k < .98;
      const split = THREE.MathUtils.smoothstep(f.gone, .23, .62);
      f.trunk.scale.x = f.trunk.scale.z = Math.max(.001, 1-split);
      f.pivot.position.y -= .44 * dt;
      if (split === 1) { scene.remove(f.pivot); fallings.splice(i, 1); }
      continue;
    }
    // a rigid pole falling around its foot, θ'' = (3g / 2L)·sin θ, a bit livelier than real life: the whole fall takes 1.4–2 s
    if (!f.hit) {
      f.om += 1.45 * (1.5 * 9.8 / f.len) * Math.sin(f.th + .105) * dt;
      f.th += f.om * dt;
      if (f.th >= ground) {
        f.th = ground;
        if (!reduced) {
          // the crash: leaves and dust burst along the trunk, the ground shakes
          for (let k = 0.35; k <= 1; k += 0.13) {
            const px = f.a.x + fx * f.len * k, pz = f.a.z + fz * f.len * k;
            spawnDebris(px, heightAt(px, pz) + 0.8, pz, 9, { colors: k > 0.55 ? ["#6f8f4a", "#8aa35a", "#a7b46a", "#5d7a3c"] : ["#8a7356", "#a38c6c"], speed: 2.2, up: 4, size: 0.12, flat: k > 0.55 });
          }
          camShake = Math.max(camShake, 0.105);
        }
        if (sound.value && soundModule) { void soundModule.noise(-8, .33); void soundModule.to(63, "sine", -10, .45); }
        f.hit = 1;
      }
    } else {
      f.rest += dt;
      const spring = reduced ? 0 : Math.sin(Math.min(Math.PI, f.rest * 9)) * Math.exp(-f.rest * 6);
      f.th = ground - Math.min(.13, f.om*.052) * spring;
      f.canopy.rotation.x = .064 * Math.sin(f.rest * 17) * Math.exp(-f.rest * 5);
      if (f.rest > .8) breakUp(f);
    }
    f.tilt.rotation.x = f.th;
  }
}
function breakUp(f: Falling) {
  f.gone = 0.0001;
  const fx = Math.sin(f.yaw), fz = Math.cos(f.yaw);
  const n = f.a.speciesKey === "holmOak" ? 2 : 3;
  // the logs, one after another along where the trunk lay
  for (let k = 0; k < n; k++) {
    const d = 1.4 + k * 1.45;
    const px = f.a.x + fx * d, pz = f.a.z + fz * d;
    newPickup("trunk", px, pz, undefined, f.yaw - Math.PI / 2);
    const p = pickups[pickups.length - 1]!;
    spawnDebris(px, p.m.position.y + 0.2, pz, 5, { colors: ["#a38c6c", "#8a7356"], speed: 1, up: 2, size: 0.08 });
  }
  // and two branches from the crown
  for (const side of [-1, 1]) {
    const d = Math.min(f.len * 0.62, 1.4 + n * 1.45 + 0.8);
    const px = f.a.x + fx * d - fz * side * 0.9, pz = f.a.z + fz * d + fx * side * 0.9;
    newPickup("branch", px, pz);
  }
  for (let k = 0.5; k <= 1; k += 0.25) {
    const px = f.a.x + fx * f.len * k, pz = f.a.z + fz * f.len * k;
    spawnDebris(px, heightAt(px, pz) + 1, pz, 8, { colors: ["#6f8f4a", "#8aa35a", "#a7b46a"], speed: 1.4, up: 2.5, size: 0.12, flat: true });
  }
  say(`Recull els ${n} troncs i les branques${hint(" (E)")}.`);
}
function chop() {
  const a = nearestTree;
  if (!a) return;
  chopped.set(a.key, Date.now());
  hideTree(a.key, true);
  removeNotch();
  say("Cap avall! L'arbre cau.");
  nearestTree = null;
  canChop.value = false;
  chopProgress.value = 0;
  saveGame();
}
const looseWood = woodpile();
const stoneMat = new THREE.MeshStandardMaterial({ color: "#a29b91", roughness: 0.9 });
function pickupWithCleanup(kind: PickupType) {
  // Loose wood shares its meshes and materials with the rest of the pile.
  if (kind === "branch" || kind === "trunk") return looseWood.make(kind,Math.floor(Math.random()*3));
  const m = pickupMesh(kind);
  // The detailed bushes share their prototype and release their own fruit clusters.
  // Other pickups own their geometry, even when the surface is shared with the world.
  if (!isFruitBush(kind)) {
    m.addEventListener("removed", () => {
      const materials = new Set<THREE.Material>();
      m.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        // mergeStatic already releases the merged nut meshes on removal.
        if (kind !== "chestnut" && kind !== "hazelnut") child.geometry.dispose();
        // Rocks can switch to the shared PBR material after the model was spawned.
        if (kind !== "stone" && child.material !== realistic?.materials.trunk) materials.add(child.material);
      });
      for (const material of materials) material.dispose();
    });
  }
  return m;
}
function newPickup(kind: PickupType, x: number, z: number, grove?: number, yaw?: number) {
  if (isFruitBush(kind) && (!fruitBushSite(x,z) || cleared(x,z,plots,1.05))) return;
  const m = pickupWithCleanup(kind);
  // Replenishment runs after the visibility pass. Never show a full-size
  // model for that one frame beyond the outer edge.
  m.visible = Math.hypot(player.x-x, player.z-z) < 61;
  if ((kind === "branch" || kind === "trunk") && m instanceof THREE.Mesh)
    restWood(m,x,z,yaw ?? Math.random()*Math.PI*2,surfaceHeight);
  else m.position.set(x, surfaceHeight(x, z) + (isFruitBush(kind) ? -0.02 : 0.08), z);
  if (kind === "stone") {
    const normal = new THREE.Vector3(surfaceHeight(x-.25,z)-surfaceHeight(x+.25,z), .5,
      surfaceHeight(x,z-.25)-surfaceHeight(x,z+.25)).normalize();
    m.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0), normal));
  }
  m.traverse((o) => { o.castShadow = true; });
  scene.add(m);
  pickups.push({ m, kind, x, z, grove });
}
// where picked-up things fall: into the open backpack (or behind the back, without one)
const bagSpot = new THREE.Vector3();
function bagTarget() {
  if (!character) return bagSpot.set(player.x, player.y + 1.3, player.z);
  const mouth = character.group.userData.bagMouth as THREE.Object3D | undefined;
  if (mouth && mouth.parent) return mouth.getWorldPosition(bagSpot);
  return bagSpot.set(0, 1.5, -1.1).applyMatrix4(character.group.matrixWorld);
}
// the model of each thing you can pick up (also used for the backpack pictures)
function pickupMesh(kind: PickupType | "trunk" | "roastedChestnuts" | "trout" | "grilledTrout" | "bread" | "honey" | "sorbet" | "pips"): THREE.Object3D {
  let m: THREE.Object3D;
  if (kind === "trunk" || kind === "branch") return looseWood.make(kind);
  if (kind === "sorbet")return sorbetCup();
  if (kind === "pips")return sunflowerSeeds();
  if (kind === "honey")return honeyJar();
  if (kind === "bread")return loaf();
  if (kind === "trout" || kind === "grilledTrout") {
    const f = riverFish("Truita");
    if (kind === "grilledTrout") f.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m?.color) { (o as THREE.Mesh).material = m.clone(); ((o as THREE.Mesh).material as THREE.MeshStandardMaterial).color.multiplyScalar(0.55).lerp(new THREE.Color("#6b3a1a"), 0.35); } });
    f.rotation.z = Math.PI / 2; // lying on its side
    return f;
  }
  if (kind === "roastedChestnuts") {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10).scale(1, 0.8, 0.75), new THREE.MeshStandardMaterial({ color: "#3a1d0e", roughness: 0.5 }));
      const open = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8), new THREE.MeshStandardMaterial({ color: "#e2c48c", roughness: 0.7 }));
      c.position.set(Math.cos(k * 1.3) * 0.07, 0.035 + (k === 4 ? 0.05 : 0), Math.sin(k * 1.3) * 0.07);
      open.position.copy(c.position).add(new THREE.Vector3(0, 0.025, 0.02));
      g.add(c, open);
    }
    return g;
  }
  if (kind === "mushroom") {
    // saffron milk cap or porcini
    const g = new THREE.Group();
    const stump = Math.random() < 0.5;
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(stump ? 0.05 : 0.03, stump ? 0.07 : 0.04, 0.16, 10), new THREE.MeshStandardMaterial({ color: stump ? "#e9dfcb" : "#d98a3a", roughness: 0.8 }));
    foot.position.y = 0.08;
    const hat = new THREE.Mesh(new THREE.SphereGeometry(stump ? 0.12 : 0.11, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: stump ? "#6e4423" : "#c8692a", roughness: 0.5 }));
    hat.scale.y = stump ? 0.65 : 0.35; hat.position.y = 0.15;
    g.add(foot, hat);
    m = g;
  } else if (isFruitBush(kind)) {
    m = fruitBush(kind);
  } else if (kind === "chestnut") {
    // open burrs with the chestnuts inside
    const g = new THREE.Group();
    const green = new THREE.MeshStandardMaterial({ color: "#8a8a3a", roughness: 0.9 });
    const brown = new THREE.MeshStandardMaterial({ color: "#5a2f17", roughness: 0.35 });
    for (let e = 0; e < 3; e++) {
      const burr = new THREE.Group();
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 8, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.65), green);
      burr.add(shell);
      for (let k = 0; k < 22; k++) {
        const p = new THREE.Mesh(new THREE.ConeGeometry(0.006, 0.06, 3), green);
        const u = Math.random() * Math.PI * 2, v = Math.PI * (0.4 + Math.random() * 0.55);
        const dir = new THREE.Vector3(Math.sin(v) * Math.cos(u), Math.cos(v), Math.sin(v) * Math.sin(u));
        p.position.copy(dir).multiplyScalar(0.09);
        p.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
        burr.add(p);
      }
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 8).scale(1, 0.8, 0.7), brown);
      c.position.y = 0.02;
      burr.add(c);
      burr.position.set((e - 1) * 0.16, 0.06, (e % 2) * 0.1);
      g.add(burr);
    }
    m = g;
  } else if (kind === "hazelnut") {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const av = new THREE.Mesh(new THREE.SphereGeometry(0.03, 10, 8).scale(1, 1.15, 1), new THREE.MeshStandardMaterial({ color: "#8a5a2b", roughness: 0.4 }));
      av.position.set(Math.cos(k * 1.7) * 0.06, 0.03, Math.sin(k * 1.7) * 0.06);
      const layer = new THREE.Mesh(new THREE.SphereGeometry(0.035, 8, 6, 0, Math.PI * 2, 0, Math.PI / 2.4), new THREE.MeshStandardMaterial({ color: "#9fa055", roughness: 0.9 }));
      layer.position.copy(av.position).add(new THREE.Vector3(0, 0.015, 0));
      g.add(av, layer);
    }
    m = g;
  } else {
    // Hover and distance fades animate the object scale. Preserve the
    // flattened stone silhouette in its geometry throughout both effects.
    const pebble = lumpyGeometry(0.22 + Math.random() * 0.12, 0.2, 2).scale(1.17, .67, .9);
    m = new THREE.Mesh(pebble, realistic?.materials.rock || stoneMat);
    m.userData.kind = "rock";
    m.rotation.y = Math.random() * Math.PI;
    m.receiveShadow = true;
  }
  if (kind === "chestnut" || kind === "hazelnut") mergeStatic(m, Infinity, m);
  return m;
}
function isFruitBush(k: PickupType) { return k === "strawberryTree" || k === "blackberry" || k === "strawberry"; }
// keeps a few branches and stones around you; new ones spawn out of sight
function refillPickups(initial = false) {
  refillX = player.x; refillZ = player.z;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const c = pickups[i]!;
    if (!c.flies && Math.hypot(c.x - player.x, c.z - player.z) > 90) { scene.remove(c.m); pickups.splice(i, 1); }
  }
  const distance = Math.hypot(player.x - chestnut.x, player.z - chestnut.z);
  if (distance < 82 && (initial || distance > 68)) {
    const week = groveWeek();
    chestnut.nuts.forEach(([u,v], i) => {
      if (gatheredWeek[i] !== week && !pickups.some(c => c.grove === i))
        newPickup("chestnut", ...chestnut.point(u,v), i);
    });
  }
  function pickupSite(x:number,z:number) {
    if (Math.abs(x) > WORLD.W / 2 - 10 || Math.abs(z) > WORLD.D / 2 - 10 || riverDistance(x, z) < 3 || surfaceHeight(x, z) > 86 || steepFace(x,z) || waterSurfaceAt(x,z) !== null) return false;
    return !cleared(x,z,plots,1.05) && !PLACES.some(l => {
      const dx=x-l.pos[0], dz=z-l.pos[1];
      if (Math.abs(dx)>15 || Math.abs(dz)>15) return false;
      const farm = l.zone === "fonaments";
      const front = farm ? MASIA.frontZ : PLACE_SIZE[l.zone]!.front;
      if (Math.abs(dx)<3 && Math.abs(dz-front-1.3)<3) return true;
      return (farm ? MASIA_SOLIDS : PLACE_SIZE[l.zone]!.solids).some(([cx,cz,r]) =>
        (dx-cx)**2+(dz-cz)**2 < (r+.9)**2);
    });
  }
  function freeVerge(x:number,z:number) {
    return Math.hypot(player.x-x,player.z-z) >= (initial ? 4 : 62)
      && !pickups.some(p=>(p.x-x)**2+(p.z-z)**2 < .85**2)
      && pickupSite(x,z);
  }
  let tries = 0;
  while (pickups.length < 36 && tries++ < 200) {
    const a = Math.random() * Math.PI * 2, r = initial ? 4 + Math.random() * 60 : 62 + Math.random() * 21;
    const x = player.x + Math.cos(a) * r, z = player.z + Math.sin(a) * r;
    if (!pickupSite(x,z)) continue;
    // branches under trees, stones near rocks, rivers and paths
    const prop = (ll: World["trees"] | World["rocks"], rr: number) => ll.some(([px, pz]) => Math.abs(px - x) < rr && Math.abs(pz - z) < rr);
    const estimate = currentSeason();
    const underTree = branchIndex ? branchIndex.any(x, z, 5) : prop(world!.trees, 5);
    let food: Food | null = null;
    for (const [f, p] of SEASON[estimate]!) {
      // mushrooms, chestnuts and hazelnuts under trees; blackberries, strawberry tree and strawberries on edges and meadows
      const goodSpot = f === "mushroom" || f === "chestnut" || f === "hazelnut" ? underTree : !underTree;
      if (goodSpot && Math.random() < p * 1.6) { food = f; break; }
    }
    if (food) {
      // Keep the opening camera and the trodden yard free of tall berry bushes.
      const [fx, fz] = placeById["fonaments/0"]!.pos;
      if (isFruitBush(food) && Math.abs(x - fx) < 9 && z > fz && z < fz + 24) continue;
      newPickup(food, x, z); continue;
    }
    const kind: PickupType = underTree ? "branch" : riverDistance(x, z) < 14 || pathDistance(x, z) < 6 || (rockIndex ? rockIndex.any(x, z, 6) : prop(world!.rocks, 6)) ? "stone" : Math.random() < 0.5 ? "branch" : "stone";
    if (kind === "stone") {
      const spot = ridgeVerge(x,z,freeVerge);
      if (spot) newPickup(kind,spot[0],spot[1]);
    } else newPickup(kind, x, z);
  }
}

const P = palette(currentSeason());

// gender: three named options, all equal, and not choosing is allowed; the body is the same for everyone
const GENDERS = [
  ["male", "Home", "M3 3h14v14H3z"],
  ["female", "Dona", "M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16zm0 4.5a3.5 3.5 0 1 1 0 7a3.5 3.5 0 0 1 0-7z"],
  ["nonbinary", "No binari", "M10 1.5l2.5 5.6 6 .6-4.5 4 1.3 6-5.3-3.1-5.3 3.1 1.3-6-4.5-4 6-.6z"],
  ["", "Sense triar", "M10 2a8 8 0 1 0 0 16a8 8 0 0 0 0-16z"],
] as const;
function pickGender(value: string) {
  if (value) look.sex = value as Look["sex"]; else delete look.sex;
  rebuildCharacter();
}
// wording for the player: masculine, feminine, and one without gender (non-binary, or not chosen)
const byGender = (m: string, f: string, n: string) => (look.sex === "male" ? m : look.sex === "female" ? f : n);
// own place in a race: "1r de 3", "1a de 3" or "en posició 1 de 3"
const placeOf = (n: number, total: number) => byGender(`${ordinal(n)} de ${total}`, `${n}a de ${total}`, `en posició ${n} de ${total}`);
function pick(key: string, value: string) {
  (look as Record<string, string>)[key] = value;
  rebuildCharacter();
}
const boardHint = "A l'aigua! El corrent t'emporta riu avall. A i D per apartar-te, espai per saltar, V per baixar.";
const swimHint = "El corrent t’arrossega riu avall. Salta a prop de la riba per sortir de l’aigua.";
let trickAir=0, trickTurns=0;
function startSurf() {
  if (surf || roll || !player.grounded || mount || inside.value || sleeping.value) return;
  const r = nearestRiver(player.x, player.z, 5);
  if (!r || !reachableBank(player,r,waterSurfaceAt,surfaceHeight)) return;
  if (!board) { board = buildBoard(); fish = buildFish(); scene.add(board.group, board.wake.mesh, fish); }
  surf = r;
  surfLean = 0;
  surf.v = 3;
  surfing.value = true;
  board.group.visible = true;
  player.goal = null; airJump.vx = 0; airJump.vz = 0;
  player.vy = 5; player.grounded = false; // hop onto the board
  fishLeap.next = time + 25 + Math.random() * 50;
  nextObstacle = time + 5 + Math.random() * 5;
  if (!touch.value) say(boardHint);
}
function stopSurf() {
  if (!surf) return;
  surfDeck = 0;
  onCrest = false;
  // Use the ordinary jump and collision path. Mid-air dismounts preserve
  // vertical speed, and a wide channel may still require a few swim strokes.
  if (!fainting && !sleeping.value) {
    Object.assign(airJump, dismountVelocity(surf));
    if (player.grounded) player.vy = 8.6;
    player.grounded = false;
  }
  if (notice.value === boardHint) notice.value = "";
  player.crouching = false;
  surf = null; trickAir=0; trickTurns=0;
  surfing.value = false;
  if (character) character.balance.on = false;
  if (spray) spray.points.visible = false;
  if (board) board.group.visible = false;
  if (fish) fish.visible = false;
  fishLeap.t = -1;
  clearObstacles();
  crash = null;
  if (character) { character.group.rotation.x = 0; character.group.rotation.z = 0; }
}
// spray thrown off both sides of the board, more the faster you go
let surfLean = 0;
let spray: { points: THREE.Points; pos: Float32Array; vel: Float32Array; life: Float32Array; next: number } | null = null;
function updateSpray(dt: number, s: Surf) {
  const N = 220;
  if (!spray) {
    const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    // a soft round drop, not a square
    const cv = document.createElement("canvas");
    cv.width = cv.height = 32;
    const cx = cv.getContext("2d")!;
    const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.7)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#f2fbff", size: 0.16, map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.9, depthWrite: false }));
    points.frustumCulled = false;
    points.userData.noAO = true;
    scene.add(points);
    spray = { points, pos, vel, life, next: 0 };
  }
  const sp = spray;
  sp.points.visible = true;
  const rx = -s.fz, rz = s.fx; // right of the flow
  const rate = (player.grounded && !surfDeck) || crash ? Math.max(0, s.v - 6) * 9 + Math.abs(surfLean) * 40 : 0; // drops a second
  sp.next += rate * dt;
  for (let i = 0; i < N && sp.next >= 1; i++) {
    if (sp.life[i]! > 0) continue;
    sp.next -= 1;
    const side = Math.random() < 0.5 + surfLean * 0.4 ? 1 : -1; // more on the outside of the turn
    const back = 0.2 + Math.random() * 0.6;
    sp.pos[i * 3] = s.x + rx * side * 0.32 - s.fx * back;
    sp.pos[i * 3 + 1] = s.y + 0.05;
    sp.pos[i * 3 + 2] = s.z + rz * side * 0.32 - s.fz * back;
    const out = 1.2 + Math.random() * 2.2, up = 1.5 + Math.random() * 2.5;
    sp.vel[i * 3] = rx * side * out - s.fx * s.v * 0.25;
    sp.vel[i * 3 + 1] = up;
    sp.vel[i * 3 + 2] = rz * side * out - s.fz * s.v * 0.25;
    sp.life[i] = 0.45 + Math.random() * 0.35;
  }
  for (let i = 0; i < N; i++) {
    if (sp.life[i]! <= 0) { sp.pos[i * 3 + 1] = -1e4; continue; }
    sp.life[i]! -= dt;
    sp.vel[i * 3 + 1]! -= 9.8 * dt;
    sp.pos[i * 3]! += sp.vel[i * 3]! * dt;
    sp.pos[i * 3 + 1]! += sp.vel[i * 3 + 1]! * dt;
    sp.pos[i * 3 + 2]! += sp.vel[i * 3 + 2]! * dt;
  }
  (sp.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
}
// on foot in the water: splashes when you go in, rings around you, the current carries you, and
// a torch goes out. Drops and rings share one small pool each.
let waterWas: "dry" | "wade" | "swim" = "dry";
let nextRing = 0, nextStep = 0, toldSwim = false;
let drops: { points: THREE.Points; pos: Float32Array; vel: Float32Array; life: Float32Array } | null = null;
const rings: { m: THREE.Mesh; t: number }[] = [];
function dropTexture() {
  const cv = document.createElement("canvas");
  cv.width = cv.height = 32;
  const cx = cv.getContext("2d")!;
  const gr = cx.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.45, "rgba(255,255,255,0.7)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  cx.fillStyle = gr; cx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(cv);
}
function splash(x: number, y: number, z: number, n: number, power: number) {
  const N = 260;
  if (!drops) {
    const pos = new Float32Array(N * 3).fill(-1e4), vel = new Float32Array(N * 3), life = new Float32Array(N);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: "#f2fbff", size: 0.15, map: dropTexture(), transparent: true, opacity: 0.9, depthWrite: false }));
    points.frustumCulled = false;
    points.userData.noAO = true;
    scene.add(points);
    drops = { points, pos, vel, life };
  }
  for (let i = 0; i < N && n > 0; i++) {
    if (drops.life[i]! > 0) continue;
    n--;
    const a = Math.random() * Math.PI * 2, r = Math.random() * 0.4;
    drops.pos[i * 3] = x + Math.cos(a) * r; drops.pos[i * 3 + 1] = y; drops.pos[i * 3 + 2] = z + Math.sin(a) * r;
    const out = (0.6 + Math.random() * 1.6) * power;
    drops.vel[i * 3] = Math.cos(a) * out; drops.vel[i * 3 + 1] = (2 + Math.random() * 3) * power; drops.vel[i * 3 + 2] = Math.sin(a) * out;
    drops.life[i] = 0.5 + Math.random() * 0.4;
  }
}
function ring(x: number, y: number, z: number) {
  // Ripples need open water on every side, especially on the steep reaches.
  const extent = 1.36;
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const h = waterSurfaceAt(x + extent * Math.cos(a), z + extent * Math.sin(a));
    if (h === null || Math.abs(h - y) > .12) return;
  }
  let r = rings.find((o) => o.t >= 1);
  if (!r) {
    if (rings.length >= 10) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.48, 0.5, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#eaf7ff", transparent: true, opacity: 0, depthWrite: false }));
    m.userData.noAO = true;
    scene.add(m);
    r = { m, t: 1 };
    rings.push(r);
  }
  r.t = 0;
  r.m.visible = true;
  r.m.position.set(x, y + 0.02, z);
}
/* ---------- jumping into deep water from a height ----------
   Counted when you go into water you can swim in from 3 m up or more: the height of the drop and the turns of
   the second jump's spin. It pays in branches. */
const diveBest = ref(0);
let airPeak = 0; // the highest you have been since you last stood on something
function waterJump(drop: number, wSurf: number) {
  const turns = Math.floor(airJump.spin / (Math.PI * 2));
  const points = Math.round(drop + turns);
  const record = points > diveBest.value;
  if (record) diveBest.value = points;
  const prize = Math.min(6, Math.floor(points / 8));
  branches.value += prize;
  splash(player.x, wSurf, player.z, 60, 2.2); ring(player.x, wSurf, player.z);
  const metres = drop.toFixed(1).replace(".", ",");
  say(`Salt a l'aigua: ${metres} m${turns ? ` i ${turns} ${turns === 1 ? "volta" : "voltes"}` : ""}. ${points} punts.${record ? " És el teu rècord." : ` El teu rècord és ${diveBest.value}.`}${prize ? ` +${prize} ${prize === 1 ? "branca" : "branques"}.` : ""}`);
  saveGame();
}
function updateWater(dt: number, wSurf: number | null, swimming: boolean, wading: boolean, walking: boolean) {
  const now = swimming ? "swim" : wading ? "wade" : "dry";
  if (character) { character.swim.on = swimming; character.swim.moving = swimming && walking; }
  if (wSurf !== null) {
    // going in: a splash, bigger if you jump in
    if (now === "swim" && waterWas === "dry" && airPeak - wSurf >= 3) waterJump(airPeak - wSurf, wSurf);
    if (now !== "dry" && waterWas === "dry") { splash(player.x, wSurf, player.z, Math.min(60, 18 + Math.abs(player.vy) * 5), 1 + Math.min(1.2, Math.abs(player.vy) * 0.08)); ring(player.x, wSurf, player.z); }
    if (swimming) {
      if (time > nextRing) { nextRing = time + (walking ? 0.45 : 1.1); ring(player.x, wSurf, player.z); }
      if (walking && time > nextStep) { nextStep = time + 0.36; splash(player.x + Math.sin(player.dir) * 0.5, wSurf, player.z + Math.cos(player.dir) * 0.5, 5, 0.45); }
      // the river carries you downstream
      const r = holdingRiverStart() ? null : nearestRiver(player.x, player.z, 6);
      if (r) {
        const drift = 1.8 * Math.max(0, 1 - Math.abs(r.u) / (r.halfW + 1)); // strongest in the middle
        const tx = player.x + r.fx * drift * dt, tz = player.z + r.fz * drift * dt;
        // The current must also slide past rocks, piers and the mill wheel.
        const [rx,rz] = resolveCollision(tx,tz);
        if (waterSurfaceAt(rx,rz) !== null) { player.x = rx; player.z = rz; }
      }
      if (torch) dropTorch("La torxa s'ha apagat a l'aigua.");
    } else if (wading && walking && time > nextStep) {
      // each step in shallow water kicks up a little splash
      nextStep = time + 0.3;
      splash(player.x, wSurf, player.z, 6, 0.5);
      if (time > nextRing) { nextRing = time + 0.5; ring(player.x, wSurf, player.z); }
    }
  }
  if (now === "swim" && waterWas !== "swim" && !toldSwim && airPeak - (wSurf ?? player.y) < 3) {
    toldSwim = true;
    say(swimHint);
  }
  if (now !== "swim" && notice.value === swimHint) notice.value = "";
  waterWas = now;
  if (drops) {
    const d = drops;
    for (let i = 0; i < d.life.length; i++) {
      if (d.life[i]! <= 0) { d.pos[i * 3 + 1] = -1e4; continue; }
      d.life[i]! -= dt;
      d.vel[i * 3 + 1]! -= 9.8 * dt;
      d.pos[i * 3]! += d.vel[i * 3]! * dt; d.pos[i * 3 + 1]! += d.vel[i * 3 + 1]! * dt; d.pos[i * 3 + 2]! += d.vel[i * 3 + 2]! * dt;
    }
    (d.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
  for (const r of rings) {
    if (r.t >= 1) continue;
    r.t = Math.min(1, r.t + dt / 1.4);
    r.m.scale.setScalar(.91 + r.t * 1.75);
    (r.m.material as THREE.MeshBasicMaterial).opacity = .19 * (1 - r.t) ** 2;
    if (r.t === 1) r.m.visible = false;
  }
}
// obstacles that turn up in the river ahead of you: jump them (or dodge the boulder)
type RiverObstacle = SurfHazard & {
  kind: ObstacleKind; group: THREE.Group; x: number; z: number; hit: boolean; foam: THREE.Material;
};
const riverObstacles: RiverObstacle[] = [];
let crash: (ReturnType<typeof startSkid> & {landed: boolean; squash: number}) | null = null;
let nextObstacle = 0;
const obstacleHinted = new Set<ObstacleKind>();
const OBSTACLE_HINT: Record<ObstacleKind, string> = {
  log: "Un tronc travessa el riu! Salta'l amb espai.",
  rock: "Una roca al mig del riu! Aparta't (A o D) o salta-la.",
  dam: "Troncs apilats! Passa pel costat o fes un doble salt.",
};
const OBSTACLE_HIT: Record<ObstacleKind, string> = {
  log: "Patacada contra el tronc! Salta'l amb espai.",
  rock: "T'has estampat contra la roca! Aparta't o salta-la.",
  dam: "Has topat amb els troncs.",
};
function clearObstacles() {
  for (const o of riverObstacles) {
    scene.remove(o.group);
    o.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); });
    o.foam.dispose();
  }
  riverObstacles.length = 0;
}
function updateObstacles() {
  if (!surf || !board) return;
  // a new one now and then, far enough ahead to see it coming
  if (time > nextObstacle && surf.v > 6 && riverObstacles.length < 3) {
    nextObstacle = time + 7 + Math.random() * 9;
    const r = Math.random();
    const kind: ObstacleKind = r < 0.45 ? "log" : r < 0.8 ? "rock" : "dam";
    let distance = 40 + surf.v * (kind === "dam" ? 2.4 : 1.8);
    let at = obstacleSite(surf, distance);
    for (let j = 0; !at && j < 12; j++) {
      distance += 2;
      at = obstacleSite(surf, distance);
    }
    if (!at) nextObstacle = time + 1.4;
    if (at && !riverObstacles.some((o) => Math.hypot(o.x - at.x, o.z - at.z) < 30) && !villageAt(at.x, at.z)) {
      const mats = { trunk: realistic?.materials.trunk || buildMaterials().planks, rock: realistic?.materials.rock || stoneMat };
      const b = buildObstacle(kind, at.halfW, mats, board.foam);
      b.group.position.set(at.x, at.y, at.z);
      b.group.rotation.y = Math.atan2(at.fx, at.fz);
      scene.add(b.group);
      riverObstacles.push({ ...b, kind, x: at.x, z: at.z, along: -distance, hit: false });
      if (!touch.value && !obstacleHinted.has(kind)) { obstacleHinted.add(kind); say(OBSTACLE_HINT[kind]); }
    }
  }
  for (let k = riverObstacles.length - 1; k >= 0; k--) {
    const o = riverObstacles[k]!;
    const dx = player.x - o.x, dz = player.z - o.z;
    if (o.contact && !o.hit) {
      o.hit = true;
      const recoil = startSkid(surf, o);
      crash = { ...recoil, landed: false, squash: 0 };
      player.vy = 2.7 + recoil.impact * 2.7;
      player.grounded = false;
      airJump.spin = 0;
      const lost = takeHit(6);
      splash(player.x + surf.fx, surf.y + .2, player.z + surf.fz, 48, 1.6);
      if (!touch.value) say(OBSTACLE_HIT[o.kind] + (lost ? ` Salut −${lost}.` : ""));
    }
    // left behind (or the river took you elsewhere): gone
    if (o.along > 40 || Math.hypot(dx, dz) > 260) {
      scene.remove(o.group);
      o.group.traverse((m) => { if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).geometry.dispose(); });
      o.foam.dispose();
      riverObstacles.splice(k, 1);
    }
  }
}
function updateSurf(dt: number, forward: number, right: number) {
  if (!surf || !board) return;
  if (sleeping.value || fainting) { stopSurf(); return; }
  const sliding = crash && crash.t < crash.duration;
  if (sliding && crash) {
    skidAlong(surf, crash, dt);
    right = crash.side * Math.sin(Math.PI * crash.t / crash.duration);
  } else if (holdingRiverStart()) {
    surf.v = 0;
    right = 0;
  } else if (!rideRiver(surf, dt, forward, right, riverObstacles, player.y - surf.y - .14)) { say("S'ha acabat el riu."); stopSurf(); return; }
  player.x = surf.x; player.z = surf.z;
  player.dir = Math.atan2(surf.fx, surf.fz);
  // the board rides the water, leaning into the turn
  surfLean += (right - surfLean) * -Math.expm1(-dt * 11);
  const bob = Math.sin(time * 4.1) * 0.05 + Math.sin(time * 6.7 + 1) * 0.03;
  // when you jump, the board comes up with you, stuck to your feet
  // a water ramp under the board: it climbs the deck and flies off the lip
  let deck = 0;
  for (const st of sites) {
    if (st.bp !== "waterRamp" || Math.abs(surf.x - st.x) > 4 || Math.abs(surf.z - st.z) > 4 || !siteDone(st)) continue;
    const dx = surf.x - st.x, dz = surf.z - st.z, c = Math.cos(st.rot), sn = Math.sin(st.rot);
    if (surf.fx * -sn + surf.fz * -c < 0.3) continue; // only when you come at it from its low end
    deck = Math.max(deck, waterRampTop(dx * c - dz * sn, dx * sn + dz * c));
  }
  // If a jump is short on the way down, skim the crest until the tail
  // is clear and then drop back to the water under ordinary gravity.
  let crest = 0;
  for (const o of riverObstacles) {
    if (o.lane === 0 && o.along <= o.clearance) crest = Math.max(crest, o.h);
  }
  if (!onCrest && surfDeck > 0.3 && deck === 0 && player.grounded && !crash) { player.vy = 4.5 + Math.min(6.5, surf.v * 0.4); player.grounded = false; airJump.used = false; }
  if (onCrest && !crest && player.grounded) {
    player.grounded = false;
    player.vy = 0;
  }
  onCrest = crest > 0;
  deck = Math.max(deck, crest);
  surfDeck = deck;
  board.group.position.set(surf.x, Math.max(surf.y + bob * (deck ? 0 : 1) + deck, player.y - 0.14), surf.z);
  board.group.rotation.set(0, player.dir, 0, "YXZ");
  if (crash && !reduced) {
    // The rail catches the water. As the rider falls forward the board
    // stays in the current, slipping sideways then righting itself.
    const recoil = Math.sin(Math.min(1,crash.t/.58)*Math.PI) * Math.exp(-crash.t*1.8);
    board.group.position.y = surf.y + bob + deck + recoil*.1;
    board.group.position.x += (surf.fz*crash.side*.55 - surf.fx*.35)*recoil;
    board.group.position.z -= (surf.fx*crash.side*.55 + surf.fz*.35)*recoil;
    board.group.rotation.z = crash.side * recoil*.71;
    board.group.rotation.y -= crash.side * recoil*.63 + surfLean*.73;
    board.group.rotation.x = recoil*.19;
  }
  // banks into the turn, rides over the ripples, and lifts its nose the faster it goes
  // The model faces local +Z, so screen right is local -X.
  board.board.rotation.z = surfLean * 0.32 + Math.sin(time * 3.3) * 0.04;
  board.board.rotation.x = -Math.min(0.14, surf.v * 0.005) + Math.sin(time * 4.1 + 0.8) * 0.05;
  if (character) {
    character.balance.on = true;
    character.balance.lean = surfLean;
    character.balance.shake = surf.bump > 0 ? surf.bump * 2.5 : 0;
  }
  if(!player.grounded && !crash){
    trickAir+=dt;
    if(airJump.used) {
      trickTurns=Math.min(1,trickTurns+dt*1.85);
      board.group.rotation.y+=Math.PI*2*trickTurns;
    }
  }else if(trickAir){
    const won=lineBonus(trickAir, Math.floor(trickTurns),!!crash);
    if(won && surf.v>2) {
      journal.spin++;
      if(race?.c.id==="river" && race.next) surfBonus=Math.min(6,surfBonus+won);
      say("Gir de 360°!"+(race?.c.id==="river"?" Bonificació acumulada de "+surfBonus.toFixed(1)+" s.":""));
      saveGame();
    }
    trickAir=trickTurns=0;
  }
  updateSpray(dt, surf);
  updateObstacles();
  if (crash) {
    crash.t += dt;
    if (!crash.landed && crash.t > 0.3 && player.grounded) {
      crash.landed = true; crash.squash = 1;
      splash(player.x, surf.y + 0.2, player.z, 60, 1.8);
    }
    crash.squash = Math.max(0, crash.squash - dt * 2.2);
    if (crash.landed && crash.squash <= 0 && crash.t >= crash.duration) crash = null;
  }
  // a fish, very rarely
  if (fish) {
    if (fishLeap.t < 0 && time > fishLeap.next) { fishLeap.t = 0; fishLeap.side = Math.random() < 0.5 ? -1 : 1; fishLeap.bit = false; }
    if (fishLeap.t >= 0) {
      fishLeap.t += dt / 0.8;
      const k = fishLeap.t, rx = -surf.fz, rz = surf.fx; // right of the flow
      const across = fishLeap.side * (1.6 - 3.2 * k);
      fish.visible = k < 1;
      fish.position.set(player.x + rx * across + surf.fx * 0.4, surf.y - 0.2 + Math.sin(Math.PI * k) * 1.5, player.z + rz * across + surf.fz * 0.4);
      fish.rotation.set(-Math.cos(Math.PI * k) * 0.9, Math.atan2(-rx * fishLeap.side, -rz * fishLeap.side), 0);
      if (!fishLeap.bit && k > 0.5) { fishLeap.bit = true; say("Un peix t'ha picat de passada!"); }
      if (k >= 1) { fishLeap.t = -1; fishLeap.next = time + 60 + Math.random() * 120; }
    }
  }
}
function rollingInWater() {
  const top = waterSurfaceAt(player.x, player.z);
  return top !== null && top - surfaceHeight(player.x, player.z) > .9 && player.y < top + .3;
}
function startRoll() {
  if (roll || surf || mount || inside.value || sleeping.value || fainting || !player.grounded || rollingInWater()) return;
  // it keeps the speed you had: from a run it shoots off, from standing it just tips forward
  const speed = Math.hypot(stepVelocity.x, stepVelocity.z) > 0.2 ? (player.running ? 12 : 6.5) : 2.5;
  roll = { vx: Math.sin(player.dir) * speed, vz: Math.cos(player.dir) * speed, angle: 0, slow: 0, groundVy: 0, pulse: 0, charge: 0, air: 0, fall: 0, puff: 0 };
  rolling.value = true;
  airJump.vx = 0; airJump.vz = 0;
  if (!rollExplained) {
    rollExplained = true;
    const pad = !!gamepads?.read(performance.now());
    say(touch.value ? "Bola! La palanca la dirigeix i enrere frena. Prem «Bola» un altre cop per aixecar-te." : pad ? "Bola! Mentre mantens RB rodoles: la palanca la dirigeix i enrere frena. Deixa anar RB per aixecar-te." : "Bola! W A S D la dirigeixen i S frena. Prem C un altre cop per aixecar-te (si t'atures, t'aixeques sense prémer res).");
  }
}
let rollExplained = false;
// standing still: curl up and spin on the spot while the key is held; letting go shoots the ball off
let chargeHeld = false;
function startCharge() {
  if (roll || surf || mount || inside.value || sleeping.value || fainting || !player.grounded || rollingInWater()) return;
  roll = { vx: 0, vz: 0, angle: 0, slow: 0, groundVy: 0, pulse: 0, charge: 0.001, air: 0, fall: 0, puff: 0 };
  rolling.value = true;
  airJump.vx = 0; airJump.vz = 0;
  if (!chargeExplained) { chargeExplained = true; say(touch.value ? "Mantén «Bola» per agafar embranzida i deixa anar per sortir disparat." : "Mantén C per agafar embranzida i deixa anar per sortir disparat."); }
}
let chargeExplained = false;
function trackHeight(x:number,z:number) {
  return Math.max(surfaceHeight(x,z), snowWell.floor(x,z));
}
function snowUnderfoot() {
  return snowWell.packed(player.x,player.z) || groundLook.snowCover.value>.46 || (currentSeason()==="winter" && snowElevation(player.x,player.y)>91);
}
const SNOW_BITS = ["#fefefe","#c6d9e8","#d2e4f1"];
const GRASS_BITS = ["#716043", "#9d834e", "#596331", "#7a6a48"];
function stopRoll() {
  if (!roll) return;
  // uncurls with a little hop, carrying on in the direction it was rolling
  if (player.grounded) { player.vy = 3.5; player.grounded = false; }
  if (Math.hypot(roll.vx, roll.vz) > 0.1) player.dir = Math.atan2(roll.vx, roll.vz);
  roll = null;
  rolling.value = false;
}
const ROLL_R = 0.62;
function updateRoll(dt: number, forward: number, right: number) {
  if (!roll) return;
  if (sleeping.value || fainting || mount || inside.value) { stopRoll(); return; }
  const r = roll;
  // gathering speed on the spot: the fur spins faster and faster, and grass flies out behind
  if (r.charge > 0) {
    if (chargeHeld && player.grounded) {
      r.charge = Math.min(1, r.charge + dt / 1.1);
      r.angle += (10 + 45 * r.charge) * dt;
      r.pulse = 0.25 + 0.2 * Math.sin(time * 30) * r.charge;
      r.puff -= dt;
      if (r.puff <= 0) { r.puff = 0.07; spawnDebris(player.x - Math.sin(player.dir) * 0.5, player.y + 0.1, player.z - Math.cos(player.dir) * 0.5, 2, { colors: GRASS_BITS, speed: 3 + 4 * r.charge, up: 2.5, size: 0.09, dir: [-Math.sin(player.dir), -Math.cos(player.dir)], flat: true }); }
      // you can aim while it spins
      const wx = -Math.sin(azimuth) * forward + Math.cos(azimuth) * right, wz = -Math.cos(azimuth) * forward - Math.sin(azimuth) * right;
      if (Math.hypot(wx, wz) > 0.3) player.dir = Math.atan2(wx, wz);
      return;
    }
    const v = 6 + 14 * r.charge;
    r.vx = Math.sin(player.dir) * v; r.vz = Math.cos(player.dir) * v;
    r.charge = 0; r.pulse = 1;
    camShake = Math.max(camShake, 0.12);
    spawnDebris(player.x, player.y + 0.1, player.z, 14, { colors: GRASS_BITS, speed: 5, up: 3.5, size: 0.1, dir: [-Math.sin(player.dir), -Math.cos(player.dir)], flat: true });
    if (sound.value && soundModule) void soundModule.noise(-14, 0.25);
  }
  // the slope of the real ground pulls the ball downhill (a rolling ball takes about 5/7 of gravity)
  const e = 0.6;
  const gx = (rollGround(player.x + e, player.z) - rollGround(player.x - e, player.z)) / (2 * e);
  const gz = (rollGround(player.x, player.z + e) - rollGround(player.x, player.z - e)) / (2 * e);
  let speed = Math.hypot(r.vx, r.vz);
  const dx = speed > 0.1 ? r.vx / speed : Math.sin(player.dir), dz = speed > 0.1 ? r.vz / speed : Math.cos(player.dir);
  if (player.grounded) {
    const pull = 32 * (5 / 7) * dt / (1 + gx*gx + gz*gz);
    r.vx -= gx * pull;
    r.vz -= gz * pull;
    // steering, as in the professional games: the ball heads where you point (relative to the camera),
    // turning at a limited rate (slower when fast), pointing against the roll brakes it, and on the flat you can push it along
    const wx = -Math.sin(azimuth) * forward + Math.cos(azimuth) * right, wz = -Math.cos(azimuth) * forward - Math.sin(azimuth) * right;
    const want = Math.min(1, Math.hypot(wx, wz));
    if (want > 0.1) {
      const tx = wx / Math.hypot(wx, wz), tz = wz / Math.hypot(wx, wz);
      const sp = Math.hypot(r.vx, r.vz);
      if (sp < 0.6) { r.vx += tx * 8 * dt; r.vz += tz * 8 * dt; }
      else {
        const ux = r.vx / sp, uz = r.vz / sp, cos = ux * tx + uz * tz;
        if (cos < -0.45) {
          // brake; braked to a stop, it gets up (it never rolls off backwards)
          if (sp < 1.2) { stopRoll(); return; }
          const k = Math.max(0, sp - 16 * want * dt) / sp; r.vx *= k; r.vz *= k;
        } else {
          // turn the velocity towards where you point, keeping its speed
          const cross = ux * tz - uz * tx, ang = Math.atan2(cross, cos);
          const rate = (3.4 - Math.min(1.8, sp * 0.07)) * want * dt;
          const a = Math.max(-rate, Math.min(rate, ang)), c = Math.cos(a), sn = Math.sin(a);
          // positive cross turns from u towards t
          const nx = ux * c - uz * sn, nz = uz * c + ux * sn;
          let ns = sp;
          if (cos > 0.3 && sp < 9) ns = Math.min(9, sp + 7 * want * dt); // a push, up to a jog
          r.vx = nx * ns; r.vz = nz * ns;
        }
      }
    }
    // rolling resistance on grass
    speed = Math.hypot(r.vx, r.vz);
    if (speed > 0) { const k = Math.max(0, speed - (0.6 + speed * 0.05) * dt) / speed; r.vx *= k; r.vz *= k; }
  }
  speed = Math.hypot(r.vx, r.vz);
  const cap = race ? 23 : 19;
  if (speed > cap) { r.vx *= cap / speed; r.vz *= cap / speed; speed = cap; }
  // move, and bounce off whatever stands in the way
  const nx = Math.max(-WORLD.W / 2 + 10, Math.min(WORLD.W / 2 - 10, player.x + r.vx * dt));
  const nz = Math.max(-WORLD.D / 2 + 10, Math.min(WORLD.D / 2 - 10, player.z + r.vz * dt));
  const [cx, cz] = moveOutside(nx, nz);
  const pushX = cx - nx, pushZ = cz - nz, push = Math.hypot(pushX, pushZ);
  if (push > 1e-4) {
    const ux = pushX / push, uz = pushZ / push;
    const vn = r.vx * ux + r.vz * uz;
    if (vn < 0) {
      r.vx -= 1.85 * vn * ux; r.vz -= 1.85 * vn * uz; // a bumper: it gives back most of the speed, so a hit turns you instead of stopping you
      if (-vn > 3) {
        if (race?.c.rolled && race.next) bumpScore.bump(race.next,time);
        r.pulse = 1; if (player.grounded) { player.vy = Math.min(6, -vn * 0.35); player.grounded = false; }
        spawnDebris(player.x - ux * 0.6, player.y + 0.6, player.z - uz * 0.6, 8, { colors: ["#8a6a48", "#6b5238", "#9a7a55"], speed: 3, up: 2.5, size: 0.08, dir: [ux, uz] });
        if (-vn > 8) camShake = Math.max(camShake, 0.1);
        if (-vn > 16 && !racing.value) {
          const lost = takeHit(8);
          if (lost) say(`Quina topada! Salut −${lost}.`);
        }
        if (sound.value && soundModule) { void soundModule.noise(-12, 0.07); void soundModule.to(90 + Math.min(60, -vn * 3), "sine", -12, 0.12); }
      }
    }
  }
  const before = rollGround(player.x, player.z);
  player.x = cx; player.z = cz;
  const after = rollGround(player.x, player.z);
  // over a crest the ground falls away faster than the ball: it flies
  if (player.grounded) {
    if (player.y + r.groundVy * dt - 16 * dt * dt > after + .07) {
      player.grounded = false;
      player.vy = Math.min(5.2,r.groundVy);
      r.groundVy = 0;
    } else r.groundVy = crestSpeed(after-before,dt,speed);
  }
  // landing: it squashes, and a landing on ground that falls away ahead turns the fall into speed
  if (!player.grounded) { r.air += dt; r.fall = Math.min(r.fall, player.vy); }
  else if (r.air > 0.12) {
    const e2 = 1.2, ahead = (rollGround(player.x + dx * e2, player.z + dz * e2) - rollGround(player.x - dx * e2, player.z - dz * e2)) / (2 * e2);
    const drop = Math.max(0, -r.fall);
    if (ahead < -0.08 && speed > 2) {
      const gain = Math.min(2, drop * Math.min(.25, -ahead * .48)), k = Math.min(cap, speed + gain) / speed;
      r.vx *= k; r.vz *= k;
    }
    r.pulse = Math.max(r.pulse, Math.min(1, drop / 10));
    if (drop > 4) spawnDebris(player.x, player.y + 0.1, player.z, Math.min(12, Math.round(drop)), { colors: GRASS_BITS, speed: 3, up: 2.5, size: 0.09, flat: true });
    if (drop > 6 && sound.value && soundModule) void soundModule.noise(-16, 0.09);
    r.air = 0; r.fall = 0;
  } else { r.air = 0; r.fall = 0; }
  // grass and earth fly out behind the ball when it goes fast
  if (player.grounded && speed > 8) {
    r.puff -= dt;
    if (r.puff <= 0) { r.puff = Math.max(0.045, 0.6 / speed); spawnDebris(player.x - dx * 0.5, player.y + 0.08, player.z - dz * 0.5, 1, { colors: GRASS_BITS, speed: 1.5 + speed * 0.08, up: 1.5 + speed * 0.06, size: 0.08, dir: [-dx * 0.6, -dz * 0.6], flat: true }); }
  }
  r.angle += (speed * dt) / ROLL_R;
  r.pulse = Math.max(0, r.pulse - dt * 4);
  if (speed > 0.3) player.dir = Math.atan2(r.vx, r.vz);
  // once it has come to a stop on its own (or you braked it), it gets up by itself
  r.slow = player.grounded && speed < 0.8 ? r.slow + dt : 0; // (while gathering speed on the spot this line is never reached)
  if (r.slow > 0.5) stopRoll();
}
function setupRaces() {
  if (courseScenery.size) return;
  setObstacleTest((x, z) => { const [a, b] = staticCollision(x, z, 0); return Math.hypot(a - x, b - z) > 0.01; });
  const wood = buildMaterials().wood;
  for (const c of courses()) {
    const g = buildGate(c.gates[0]!, wood, false);
    g.cloth.opacity = 0.95;
    courseScenery.set(c.id, { gates: [g], flags: null });
    scene.add(g.group);
  }
}
// your own courses: every finished start gate runs to the nearest finished finish gate (yours or a friend's) within 500 m
type OwnCourse = Course & { own: true };
function ownCourses(): OwnCourse[] {
  const ends = sites.filter((st) => st.bp === "finishGate" && siteDone(st));
  const gateOf = (st: Site) => ({ x: st.x, z: st.z, y: st.s!.group.position.y, dir: st.rot, half: GATE_HALF });
  const list: OwnCourse[] = [];
  for (const st of sites) {
    if (st.bp !== "startGate" || !siteDone(st)) continue;
    let end: Site | null = null, best = 500;
    for (const o of ends) { const d = Math.hypot(o.x - st.x, o.z - st.z); if (d < best) { best = d; end = o; } }
    if (!end) continue;
    // the gates in between: those that don't take you much out of the way, from the nearest to the start to the farthest
    const far = (o: Site) => Math.hypot(o.x - st.x, o.z - st.z);
    const mids = sites.filter((o) => o.bp === "midGate" && siteDone(o) && far(o) + Math.hypot(o.x - end!.x, o.z - end!.z) < best * 1.6 + 40).sort((a, b) => far(a) - far(b));
    const through = mids.length ? ` Abans s'ha de passar per ${mids.length === 1 ? "la porta de pas groga" : `les ${mids.length} portes de pas grogues, de la més propera a la sortida a la més llunyana`}.` : "";
    list.push({ id: `own:${st.id}`, name: st.owner ? "Cursa d'un amic" : "Cursa teva", hint: `L'arribada és la porta de quadres, a ${Math.round(best / 10) * 10} m.${through} El camí el tries tu.`, gates: [gateOf(st), ...mids.map(gateOf), gateOf(end)], own: true });
  }
  return list;
}
const anyCourse = (id: string) => courses().find((o) => o.id === id) || ownCourses().find((o) => o.id === id);
/* ---------- a race with friends, all at once ----------
   Whoever calls it at a start gate sets a countdown; every friend standing by that gate is in. The clock starts
   for everybody when the countdown ends, each one says which gate they are at, and the order shows on screen. */
type Racer = { name: string; next: number; time: number };
type RacePacket = { id: string; run: string; from: number; name: string };
let group: { id: string; run: string; startAt: number; racers: Map<number, Racer>; said: number } | null = null; // startAt: performance.now()
const GROUP_COUNT = 6000;
const myName = () => look.name || "Un amic";
let raceNotice: typeof noticeTimer;
function sayRace(text: string) {
  say(text);
  raceNotice = noticeTimer;
}
// Do not let the current wash a swimmer or their board past the
// starting line while the gates still ignore crossings.
function holdingRiverStart() {
  return !!group && group.said > 0 && race?.next === 0 && race.c.id === "river" &&
    through(race.c.gates[0]!, player.x, player.z, player.y);
}
function callGroupRace(c: Course) {
  if (network.state.value !== "inside" || !playingFriends.value.length) { say("Per fer una cursa amb amics n'hi ha d'haver algun a la partida."); return; }
  if(c.mounted && !mount){say("Munta el cabirol o el senglar abans de sortir.");return;}
  armRace(c, true);
  const run = [network.me(), Date.now()].join("-");
  group = { id: c.id, run, startAt: performance.now() + GROUP_COUNT, racers: new Map(), said: 9 };
  network.emit("raceCall", { id: c.id, run, from: network.me(), name: myName(), in: GROUP_COUNT });
  sayRace(`Cursa amb amics a «${c.name}»: sortida d'aquí a ${GROUP_COUNT / 1000} segons. Hi entra qui sigui a la porta de sortida.`);
}
network.on("raceCall", (d) => {
  const { id, run, from, name, in: wait } = d as RacePacket & { in: number };
  if (!run || !(wait > 0 && wait <= GROUP_COUNT)) return;
  const c = anyCourse(id);
  if (!c || document.hidden) return;
  const g0 = c.gates[0]!;
  if (race || inside.value || Math.hypot(player.x - g0.x, player.z - g0.z) > 30) { say(`${name} fa una cursa amb amics a «${c.name}». Per a la pròxima, ves a la porta de sortida.`); return; }
  if(c.mounted && !mount){say("Munta el cabirol o el senglar abans de sortir.");return;}
  armRace(c, true);
  group = { id, run, startAt: performance.now() + wait, racers: new Map([[from, { name, next: 0, time: 0 }]]), said: 9 };
  network.emit("raceIn", { id, run, from: network.me(), name: myName() });
  sayRace(`${name} crida a cursa a «${c.name}»: sortida d'aquí a ${Math.round(wait / 1000)} segons.`);
});
network.on("raceIn", (d) => {
  const { id, run, from, name } = d as RacePacket;
  if (!group || group.id !== id || group.run !== run) return;
  if (!group.racers.has(from)) group.racers.set(from, { name, next: 0, time: 0 });
  network.emit("raceAt", { id, run, from: network.me(), name: myName(), next: race?.next || 0 }); // so the newcomer knows me too
});
network.on("raceAt", (d) => {
  const { id, run, from, name, next } = d as RacePacket & { next: number };
  if (!group || group.id !== id || group.run !== run) return;
  const o = group.racers.get(from);
  if (o) o.next = Math.max(o.next, next); else group.racers.set(from, { name, next, time: 0 });
});
network.on("reset", () => {
  if (group) endRace(false);
  roomBest.value = {};
  hide = null;
  hideView.value = null;
});
function leaveRace(id: unknown) {
  // A finish still counts if the other player leaves the room afterwards.
  if (!group || typeof id !== "number" || group.racers.get(id)?.time || !group.racers.delete(id)) return;
  if (!group.racers.size && performance.now() < group.startAt) endRace(false);
}
network.on("raceOut", (d) => {
  const { id, run, from } = d as Pick<RacePacket, "id" | "run" | "from">;
  if (group && group.id === id && group.run === run) leaveRace(from);
});
network.on("left", leaveRace);
network.on("away", leaveRace);
const ordinal = (n: number) => `${n}${n === 1 ? "r" : n === 2 ? "n" : n === 3 ? "r" : n === 4 ? "t" : "è"}`;
let bumpScore=trailScore();
let surfBonus=0;
function armRace(c: Course, quiet = false) {
  if(competition.value || chase || relay || hide || fishing)return;
  if(c.mounted && !mount){say("Munta el cabirol o el senglar abans de sortir.");return;}
  bumpScore=trailScore();surfBonus=0;
  if (race) endRace();
  const display = courseScenery.get(c.id);
  if (display) {
    // Reuse the actual start cloth and lazily prepare the rest once.
    if (display.gates.length === 1) {
      const wood = buildMaterials().wood;
      for (let i=1; i<c.gates.length; i++) {
        display.gates.push(buildGate(c.gates[i]!, wood, i===c.gates.length-1));
      }
      if (c.rolled) display.flags = buildFlags(c, wood);
    }
    for (const gate of display.gates.slice(1)) scene.add(gate.group);
    if (display.flags) scene.add(display.flags);
  }
  const gates = display?.gates ?? [], flags = display?.flags ?? null;
  race = { c, next: 0, t0: 0, gates, penalty: 0, missed: 0, along: null, splits: [], trace: [], note: "", flags };
  racing.value = true;
  canRace.value = null;
  const best = raceBest.value[c.id];
  if (quiet) return;
  sayRace(`${c.name}: el rellotge es posa en marxa quan passes la primera porta. ${c.hint}${best ? ` El teu rècord: ${clock(best)}.` : ""}`);
  network.emit("raceStart", { name: look.name || "Un amic", id: c.id });
}
function endRace(abandoned = true) {
  if (!race) return;
  if (group && abandoned) network.emit("raceOut", { id: group.id, run: group.run, from: network.me() });
  // An old countdown should not outlive the race. Keep a later message
  // (especially the result or a new record) on screen.
  if (raceNotice !== undefined && noticeTimer === raceNotice) {
    clearTimeout(raceNotice);
    notice.value = "";
  }
  raceNotice = undefined;
  const start = race.gates[0];
  if (start) {
    start.cloth.opacity = .95;
    start.cloth.emissiveIntensity = 0;
  }
  for (const g of race.gates.slice(1)) scene.remove(g.group);
  if (race.flags) scene.remove(race.flags);
  if (ghost) ghost.visible = false;
  race = null;
  group = null;
  racing.value = false;
  raceView.value = null;
}
function updateRace() {
  if (!race) return;
  const r = race, c = r.c;
  const g = c.gates[r.next]!;
  r.gates.forEach((v, i) => {
    const isNext = i === r.next;
    v.cloth.opacity = isNext ? 0.95 : i > r.next ? 0.3 : 0.12;
    v.cloth.emissiveIntensity = isNext ? 0.35 + 0.25 * Math.sin(time * 6) : 0;
  });
  // with friends: nobody starts before the countdown ends, and the clock starts then for everybody
  const wait = group ? group.startAt - performance.now() : 0;
  if (group && wait > 0) {
    const s = Math.ceil(wait / 1000);
    if (s < group.said && s <= 3) { group.said = s; sayRace(`${s}`); }
    raceView.value = { name: c.name, time: `Sortida en ${s}`, gate: `${group.racers.size + 1} a la sortida`, best: "" };
    return;
  }
  if (group && group.said > 0) {
    if (!group.racers.size) {
      endRace(false);
      say("No hi ha ningú més a la sortida.");
      return;
    }
    group.said = 0;
    sayRace("Ja!");
  }
  // a rolled course: the gates are narrow, and crossing a gate's line outside its posts counts as a miss
  let passed = false, missedIt = false;
  if(c.mounted && !mount){endRace();say("Has baixat de la muntura.");return;}
  if (r.next>0 && r.trace.length<3*6000) {
    const samples=Math.min(6000,Math.floor((time-r.t0)*10));
    while(r.trace.length/3<samples)r.trace.push(Math.round(player.x*10)/10,Math.round(player.y*10)/10,Math.round(player.z*10)/10);
  }
  if (g.rail) {
    const l=gateLine(g,player.x,player.z);
    const step=crossing(r.along,l.along,l.across,g.half,player.y-surfaceHeight(player.x,player.z));
    passed=step!=="approach";missedIt=step==="miss";
    r.along=passed?null:l.along;
  } else if (c.rolled && r.next > 0) {
    const l = gateLine(g, player.x, player.z);
    if (through(g, player.x, player.z, player.y) && Math.abs(l.across) <= g.half + 0.3) passed = true;
    else if ((r.along !== null && r.along < 0 && l.along >= 0) || l.along > 25) { passed = true; missedIt = Math.abs(l.across) > g.half + 0.3 || player.y - g.y >= 4; }
    r.along = passed ? null : l.along;
    // it is run as a ball: if you got up, moving curls you up again
    if (!roll && player.grounded && Math.hypot(stepVelocity.x, stepVelocity.z) > 0.2) startRoll();
  } else passed = through(g, player.x, player.z, player.y);
  if (passed) {
    if (r.next === 0) {
      if (group) r.t0 = time + wait / 1000; else { r.t0 = time; sayRace("Ja!"); }
      if (c.rolled) startRoll();
    } else {
      if(c.rolled)bumpScore.pass(!missedIt);
      if (missedIt) { r.penalty += MISS_PENALTY; r.missed++; }
      const now = Math.max(.01,time - r.t0 + r.penalty - surfBonus), before = raceRuns.value[c.id]?.splits[r.next - 1];
      r.splits.push(now);
      r.note = [missedIt ? `Porta fallada: +${MISS_PENALTY} s` : "", before ? `${signed(now - before)} respecte del teu rècord` : ""].filter(Boolean).join(" · ");
    }
    r.next++;
    if (group) network.emit("raceAt", { id: c.id, run: group.run, from: network.me(), name: myName(), next: r.next });
    if (r.next >= c.gates.length) {
      const t = Math.max(.01,time-r.t0+r.penalty-surfBonus);
      if(c.rolled)journal.pinball=Math.max(journal.pinball,bumpScore.points());
      const before = raceBest.value[c.id];
      const record = !before || t < before;
      if (record) raceBest.value = { ...raceBest.value, [c.id]: t };
      if (record && r.trace.length>=6 && r.trace.length<18000 && !c.id.startsWith("own:")) raceRuns.value = { ...raceRuns.value, [c.id]: { splits: r.splits, trace: r.trace } };
      const room = roomBest.value[c.id];
      if (!room || t < room.time) roomBest.value = { ...roomBest.value, [c.id]: { name: look.name || "Tu", time: t } };
      const place = group?.racers.size ? 1 + [...group.racers.values()].filter((o) => o.time > 0).length : 0;
      const mark = c.marks ? c.marks.findIndex((m) => t <= m) : -1;
      const marks = c.marks ? (mark >= 0 ? ` Has fet la ${mark + 1}a marca (${clock(c.marks[mark]!)}).` : ` Cap marca: la 3a és ${clock(c.marks[2])}.`) : "";
      const misses = r.missed ? ` ${r.missed} ${r.missed === 1 ? "porta fallada" : "portes fallades"} (+${r.missed * MISS_PENALTY} s).` : "";
      say(`Arribada! ${c.rolled?bumpScore.points()+" punts · ":""}${place ? `Has arribat ${placeOf(place, group!.racers.size + 1)}. ` : ""}${c.name}: ${clock(t)}.${misses}${marks}${record ? (before ? ` Nou rècord (abans ${clock(before)})!` : " És el teu primer temps.") : ` El teu rècord és ${clock(before!)}.`}`);
      network.emit("race", { name: look.name || "Un amic", id: c.id, run: group?.run, time: t, from: network.me() });
      saveGame();
      endRace(false);
      return;
    }
  } else if (!(c as OwnCourse).own && Math.hypot(player.x - g.x, player.z - g.z) > 160) {
    say("Massa lluny de la porta: cursa abandonada.");
    endRace();
    return;
  }
  // the ghost of your best run rolls beside you
  const run = showGhost.value && r.next > 0 ? raceRuns.value[c.id] : undefined;
  if (run && run.trace.length >= 6) {
    if (!ghost) {
      ghost = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), new THREE.MeshBasicMaterial({ color: "#f2e2c4", transparent: true, opacity: 0.32, depthWrite: false }));
      scene.add(ghost);
    }
    const f = Math.min(run.trace.length / 3 - 1, Math.max(0, (time - r.t0) * 10)), i = Math.min(run.trace.length / 3 - 2, Math.floor(f)), k = f - i, at = (n: number) => run.trace[i * 3 + n]! + (run.trace[i * 3 + 3 + n]! - run.trace[i * 3 + n]!) * k;
    ghost.position.set(at(0), at(1) + 0.62, at(2));
    ghost.visible = true;
  } else if (ghost) ghost.visible = false;
  const best = raceBest.value[c.id];
  const room = roomBest.value[c.id];
  raceView.value = {
    name: c.name+(c.rolled?" · "+bumpScore.points()+" punts":surfBonus?" · −"+surfBonus.toFixed(1)+" s":""),
    time: r.next === 0 && !group ? "0:00,0" : clock(time - (r.next === 0 ? time + wait / 1000 : r.t0) + r.penalty - surfBonus),
    gate: (r.next === 0 ? "Passa per la porta de sortida" : `Porta ${r.next} de ${c.gates.length - 1}`) + (r.note ? ` · ${r.note}` : "") + (group?.racers.size ? ` · vas ${placeOf(1 + [...group.racers.values()].filter((o) => o.time > 0 || o.next > r.next).length, group.racers.size + 1)}` : ""),
    best: [best ? `Rècord ${clock(best)}` : "", c.marks ? `Marques ${c.marks.map(clock).join(" · ")}` : "", room && room.name !== (look.name || "Tu") ? `${room.name} ${clock(room.time)}` : ""].filter(Boolean).join(" · "),
  };
}
network.on("raceStart", (d) => {
  const { name, id } = d as { name: string; id: string };
  const c = anyCourse(id);
  if (c) say(`${name} ha sortit a la cursa «${c.name}». Si vols competir, ves a la sortida.`);
});
network.on("race", (d) => {
  const { name, id, run, time: t, from } = d as { name: string; id: string; run?: string; time: number; from?: number };
  const c = anyCourse(id);
  if (!c || !(t > 0)) return;
  if (group && group.id === id && group.run === run && from !== undefined) { const o = group.racers.get(from); if (o) o.time = t; }
  const room = roomBest.value[id];
  if (!room || t < room.time) roomBest.value = { ...roomBest.value, [id]: { name, time: t } };
  say(`${name} ha acabat «${c.name}» en ${clock(t)}.`);
});
async function refreshWeather(tell = false) {
  if (!home) return;
  lastWeather = time;
  try {
    weather = await fetchWeather(home);
    weatherText.value = describe(weather);
    if (tell) say(`A casa teva ara ${weatherText.value}. El joc fa el mateix temps.`);
  } catch {
    if (tell) say("Ara no s'ha pogut saber el temps de casa teva. Ho tornarem a provar d'aquí a una estona.");
  }
  updateSky(true);
}
async function toggleWeather() {
  if (weatherOn.value) {
    weatherOn.value = false; home = null; weather = null; weatherText.value = "";
    localStorage.removeItem(WEATHER_KEY);
    updateSky(true);
    say("El temps del joc torna a ser el de sempre.");
    return;
  }
  say("Demanant al navegador on ets…");
  try {
    home = await locate();
  } catch {
    say("Sense permís per saber on ets, el temps del joc continua sent el de sempre.");
    return;
  }
  weatherOn.value = true;
  localStorage.setItem(WEATHER_KEY, JSON.stringify(home));
  await refreshWeather(true);
}
let skyInside = false, cloudCover = 0;
function updateSky(force = false) {
  if (!scene || !world) return;
  const hour = skyHour ?? gameHour ?? undefined;
  // again when the hour has moved enough to see it (the sun a third of a degree), or every 15 s for the weather
  const moved = hour === undefined ? 0 : Math.abs(hour - lastSkyHour);
  if (!force && skyInside === !!inside.value && time - lastSky < 15 && Math.min(moved, 24 - moved) < 0.006) return;
  skyInside = !!inside.value;
  lastSky = time;
  lastSkyHour = hour ?? -1;
  sky = daylight(new Date(), hour, home);
  const w = weather;
  const overcast = w ? Math.min(1, w.storm ? 1 : w.cloud * 0.75 + Math.max(w.rain, w.snow) * 0.4 + (w.fog ? 0.5 : 0)) : 0;
  cloudCover = overcast;
  groundLook.rain.value = w?.rain ?? 0;
  for (const st of sites) {
    if (st.lamp) lightPost(st.lamp.source, st.lamp.pane, sky.sun, st.aqua === true);
    if (st.s?.plan && !siteDone(st) && !blueprintById[st.bp].furniture) shadeOutdoorPlan(st.s);
  }
  const hemi = world.group.children.find((o): o is THREE.HemisphereLight => !!(o as THREE.HemisphereLight).isHemisphereLight);
  outdoorLight(scene, world.sun, hemi, sky, overcast, skyInside);
  if (skyInside) lightRoom?.(sky.sun, sky.dusk, overcast, quality.bloom);
  lightPlants(sky.sun * (1 - 0.35 * overcast), sky.dusk);
  shadeLift.value = 0.31 * sky.sun * (1 - 0.45 * overcast);
  if (scene.fog) {
    const f = scene.fog as THREE.Fog;
    f.color.copy(FOG_NIGHT).lerp(FOG_DAY, sky.sun).lerp(FOG_DUSK, sky.dusk * 0.6 * (1 - overcast)).lerp(FOG_GREY, overcast * sky.sun * 0.8);
    // rain and low cloud close the view in; fog much more
    f.near = w?.fog ? 4 : 57 - 38 * overcast;
    f.far = w?.fog ? 110 : 950 - 600 * Math.max(overcast * 0.6, w ? Math.max(w.rain, w.snow) : 0);
    fogBase.near = f.near; fogBase.far = f.far; fogBase.color.copy(f.color);
  }
  if (!stars) { stars = buildStars(); dome = buildDome(); scene.add(dome.mesh, stars.points); }
  paintDome(dome!, sky, overcast);
  dome!.mesh.visible = !skyInside;
  stars.mat.opacity = 0.95 * sky.night * (1 - overcast);
  stars.wordMats[0]!.opacity = sky.night * (1 - overcast); // the "Study!" constellation
  stars.wordMats[1]!.opacity = 0.45 * sky.night * (1 - overcast);
  stars.points.visible = sky.night > 0.01;
}
function rebuildCharacter() {
  if (!scene) return;
  if (character) scene.remove(character.group);
  character = buildCharacter(look);
  character.group.traverse(o => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    // The opaque undercoat casts the silhouette once, not once per hair shell.
    mesh.castShadow = !mesh.userData.noAO;
    mesh.receiveShadow = true;
  });
  scene.add(character.group);
  if (spinBall) scene.remove(spinBall.group, ...spinBall.trail);
  spinBall = buildSpinBall(look.color);
  spinBall.ball.traverse((o) => ((o as THREE.Mesh).castShadow = true));
  scene.add(spinBall.group, ...spinBall.trail);
  styleMeshes(character.group);
  styleMeshes(spinBall.group);
  for (const trail of spinBall.trail) styleMeshes(trail);
}

function addShelter(x: number, z: number) {
  const r = buildShelter();
  r.position.set(x, heightAt(x, z), z);
  scene.add(r);
  shelterObjs.push(r);
  const f = createFire(0.55);
  f.group.position.set(0, 0.1, 1.9);
  r.add(f.group);
  siteLights.add(f.light);
  shelterFires.push(f);
  styleMeshes(r);
}

/* ---------- building: pick a blueprint, place its ghost, fill it piece by piece ---------- */
// owner: the friend whose building this is (none for your own, which is the only kind you save)
type Site = { id: string; bp: BlueprintId; x: number; z: number; rot: number; built: number; s: Structure | null; solids: Solid[]; fire: Fire | null; owner?: number; ripeAt?: number; watered?: boolean; field?: Field; aqua?: boolean; extinguished?: boolean; pattern?: string; kite?: boolean; lamp?: { source: THREE.PointLight; pane: THREE.MeshStandardMaterial } };
type SiteLite = Pick<Site, "id" | "bp" | "x" | "z" | "rot" | "built" | "ripeAt" | "watered" | "field" | "aqua" | "extinguished" | "pattern" | "kite">;
const sites: Site[] = [];
const bees = apiary<Site>();
const workArea = siteReach(sites, st => {
  const bp = blueprintById[st.bp];
  return Math.max(amenityRange, workExtent(bp.radius, !!st.field, bp.furniture && !siteDone(st)));
});
let swarm: ReturnType<typeof foragers> | undefined;
let comb: THREE.Mesh | undefined;
const honeyReady=ref(false), linksBed=ref(false);
const extraBerry=computed(()=>{
  void siteTick.value;
  const st=doneNear.value;
  return !!(beeLore.value && st?.bp==="gardenBed" && bees.hiveFor(st));
});
// These queries run several times per step (including both paws).
// Furnishings and decorations never enter either set.
const homes = new Set<Site>();
const pens = new Set<Site>();
const decks = new Set<Site>();
const bridges = new Map<Site, ReturnType<typeof bridgeDeck>>();
// A swimmer under the arch has the same map coordinates as a walker.
// Persist only the supporting site's identity, never an arbitrary height.
function savedBridgeId() {
  if (inside.value || surf || ride) return;
  for (const [site, deck] of bridges) {
    if (site.owner) continue;
    const floor = bridgeFloor(deck, player.x, player.z, Infinity);
    if (Number.isFinite(floor) && player.y >= floor - .08) return site.id;
  }
}
const buildOpen = ref(false);
const planner=ref<InstanceType<typeof FieldPlanner>|null>(null);
let draftField=readField(null);
const replant=shallowRef<Site|null>(null);
function planHarvest(st:Site) {
  buildOpen.value=true;
  pickTab("field");
  replant.value=st;
}
function submitField(plan:Field){
  if(plan.rows.includes("flax")&&!granary.seed)return;
  if(plan.rows.includes("sunflower")&&!granary.sunSeed)return;
  if(replant.value){
    const target=replant.value;
    if(target===doneNear.value) harvestBed(plan);
    buildOpen.value=false;
    return;
  }
  draftField=readField(plan);
  startPlacing("field");
}
// Movement is imperative. Refresh the reactive catalogue on EVERY opening,
// including when no materials or building stages have changed since outside.
const buildHome = shallowRef<Site | null>(null);
const canFurnish = computed(() => !!buildHome.value);
const choosingFurniture = ref(false);
const roomFurniture = computed(() => {
  const room = buildHome.value;
  if (!room) return [];
  void siteTick.value;
  return sites.filter(st => !st.owner && st.s && blueprintById[st.bp].furniture && homeAt(st.x, st.z, 0, true) === room);
});
watch(buildOpen, open => {
  choosingFurniture.value = false;
  buildHome.value = open ? homeAt(player.x, player.z, 0, true) : null;
  if (!open) {replant.value=null;return;}
  if (canFurnish.value) pickTab("furniture");
  else if (buildTab.value === "furniture") pickTab("works");
}, {flush:"sync"});
const buildTab = ref<"works" | "move" | "furniture" | "field">("works");
const buildPick = ref<BlueprintId>("campfire");
const buildShown = computed(() => buildList.value.filter((b) => (b.id==="field" ? "field" : b.furniture ? "furniture" : b.move ? "move" : "works") === buildTab.value));
const buildChosen = computed(() => buildShown.value.find((b) => b.id === buildPick.value) || buildShown.value[0]);
function pickTab(t: typeof buildTab.value) { replant.value=null; buildTab.value = t; buildPick.value = buildShown.value[0]!.id; }
const placing = ref<BlueprintId | null>(null);
const arrangingFurniture=computed(()=>!!placing.value && !!blueprintById[placing.value].furniture);
const overheadSite = ref(false);
const siteOverview = computed(() => !!placing.value && !arrangingFurniture.value && overheadSite.value);
const siteOffset = new THREE.Vector2();
const placeWhy = ref("");
let placeStruct: Structure | null = null;
const placeAt = { x: 0, z: 0, rot: 0, turn: 0 }; // turn: extra rotation with the mouse wheel
let placeTurnGoal = 0; // where the wheel wants the rotation; placeAt.turn follows it smoothly
const siteNear = shallowRef<Site | null>(null);
// Keep the last deliberate placement selected while standing there, even
// when another worksite is closer. Walking away returns to proximity selection.
let selectedWork: Site | null = null;
const selectedAt = new THREE.Vector2();
function selectWork(st: Site) {
  if (siteDone(st)) return;
  selectedWork = st;
  selectedAt.set(player.x, player.z);
}
const working = ref(false);
const workProgress = ref(0);
const siteTick = ref(0); // bumps whenever a site changes, so the HUD text follows
const villagesBuilt = computed(() => { void siteTick.value; return settlements(sites); });
type BuildPiece = Structure["pieces"][number];
const fittingPieces: { pose: (p: number) => void; phase: number }[] = [];
let queuedPiece = false;
let stroke: { site: Site; piece: BuildPiece; index: number; phase: number; pose: (p: number) => void } | null = null;
function beginWork() {
  if (!siteNear.value || placing.value || cooking.value || sleeping.value || fishing) return;
  queuedPiece = true;
  working.value = true;
}
function stopWork() {
  working.value = queuedPiece = false;
  if (stroke) stroke.pose(1);
  stroke = null;
  workProgress.value = 0;
  if (character) character.work.on = false;
}
function fitRemote(piece: BuildPiece) {
  if (!reduced) fittingPieces.push({ pose: fitPiece(piece.obj, piece.needs, 1), phase: .32 });
}
function impact(piece: BuildPiece, complete: boolean) {
  const stone = piece.needs === "stone";
  if (!reduced) {
    piece.obj.updateWorldMatrix(true, true);
    const box = new THREE.Box3().setFromObject(piece.obj);
    if (!box.isEmpty()) {
      const point = box.clampPoint(new THREE.Vector3(player.x, player.y + 1, player.z), new THREE.Vector3());
      spawnDebris(point.x, point.y, point.z, complete ? 13 : 7, {
        colors: stone ? ["#b6aea2", "#79736a", "#ddd4be"] : ["#e7c288", "#a47243", "#dab182"],
        speed: stone ? .86 : 1.45, up: 1.7, size: stone ? .046 : .061, flat: !stone,
      });
    }
  }
  if (sound.value && soundModule) {
    void soundModule.noise(stone ? -13 : -18, stone ? .115 : .055);
    void soundModule.to(stone ? 412 : piece.needs === "log" ? 132 : 193, "triangle", -15, complete ? .19 : .092);
  }
}
let leafMat: THREE.Material | null = null;
// built wood is dark: in the shade it went almost black. It takes more of the sky's light than the trees do (their bark is left as it is)
const shadeLitMats = new Map<string, THREE.Material>();
const shadeLift = { value: 0.5 }; // follows the daylight: none at night
function shadeLit(key: string, src?: THREE.Material) {
  if (!src) return undefined;
  let out = shadeLitMats.get(key);
  if (!out) {
    out = src.clone();
    const cache = src.customProgramCacheKey();
    out.onBeforeCompile = (sh, r) => {
      src.onBeforeCompile(sh, r);
      sh.uniforms.uShadeLift = shadeLift;
      sh.fragmentShader = sh.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uShadeLift;")
        .replace("#include <opaque_fragment>", "outgoingLight += diffuseColor.rgb * uShadeLift;\n#include <opaque_fragment>");
    };
    out.customProgramCacheKey = () => cache + "-shade-lit";
    shadeLitMats.set(key, out);
  }
  return out;
}
function buildMaterials() {
  const m = realistic?.materials;
  // leafy cover: the real leaf-litter texture, a bit greener (cut branches still have fresh leaves)
  const litter = m?.path as THREE.MeshStandardMaterial | undefined;
  if (!leafMat || (litter && !(leafMat as THREE.MeshStandardMaterial).map)) {
    leafMat = new THREE.MeshStandardMaterial({ map: litter?.map || null, normalMap: litter?.normalMap || null, color: litter ? "#9aa872" : "#5b7442", roughness: 1, side: THREE.DoubleSide });
  }
  return {
    roof: m?.roof || new THREE.MeshStandardMaterial({color:"#a95c3f",roughness:.89}),
    wood: shadeLit("trunk", m?.trunk) || new THREE.MeshStandardMaterial({ color: "#7d5b3e", roughness: 0.95 }),
    rock: m?.rock || new THREE.MeshStandardMaterial({ color: "#8a847a", roughness: 0.95 }),
    leaf: leafMat,
    masonry: m?.wall || new THREE.MeshStandardMaterial({ color: "#9c9286", roughness: 0.95 }),
    paving: m?.paving || new THREE.MeshStandardMaterial({ color: "#a39c90", roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }),
    earth: m?.earth || new THREE.MeshStandardMaterial({ color: "#9a7d5c", roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    gravel: m?.gravel || new THREE.MeshStandardMaterial({ color: "#b9b2a6", roughness: 1, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }),
    joinery: shadeLit("joinery", m?.movingWood),
    ashlar: m?.ashlar,
    planks: shadeLit("wood", m?.wood) || new THREE.MeshStandardMaterial({ color: "#8a6a4a", roughness: 0.9 }),
  };
}
const haveOf = (m: BuildMaterial) => (m === "branch" ? branches : m === "stone" ? stones : logs);
const matText = (m: BuildMaterial, n: number) => `${n} ${MATERIAL_NAME[m][n === 1 ? 0 : 1]}`;
// what you have learned of a knowledge block
const learnedHere = (zone: string) => learned.value.filter((n) => n.categorySlug === zone ).length;
const visibleBuilt = (st: Site) => st.built;
const siteDone = (st: Site) => !!st.s && visibleBuilt(st) >= st.s.pieces.length;
function shelterInReach(x:number,z:number,range:number) {
  for (const [rx,rz] of shelters.value)
    if ((x-rx)**2+(z-rz)**2 < range**2) return true;
  for (const st of workArea(x,z,siteTick.value))
    if (st.bp==="shelter" && (x-st.x)**2+(z-st.z)**2 < range**2 && siteDone(st)) return true;
  return false;
}
function amenityFloor(st:Site) {
  return siteDone(st) ? st.s!.group.position.y : undefined;
}
function siteGround(x: number, z: number, r: number) {
  const hs = [heightAt(x, z), ...[0, 1, 2, 3].map((k) => heightAt(x + Math.cos((k * Math.PI) / 2) * r, z + Math.sin((k * Math.PI) / 2) * r))];
  return { y: Math.min(...hs) - 0.05, top: Math.max(...hs) + 0.02, slope: Math.max(...hs) - Math.min(...hs) };
}
// the finished home (cabin or house) that has this point inside its walls
function homeAt(x: number, z: number, margin = 0.3, mineOnly = false): Site | null {
  for (const st of homes) {
    const home = blueprintById[st.bp].home;
    if (!home || !siteDone(st) || (mineOnly && st.owner)) continue;
    const dx = x - st.x, dz = z - st.z, c = Math.cos(st.rot), sn = Math.sin(st.rot);
    const lx = dx * c - dz * sn, lz = dx * sn + dz * c;
    if (Math.abs(lx) < home.w / 2 - margin && Math.abs(lz) < home.d / 2 - margin) return st;
  }
  return null;
}
function baseY(bp: BlueprintId, x: number, z: number) {
  if (blueprintById[bp].furniture) {
    const home = homeAt(x, z, 0);
    if (home && home.s) return home.s.group.position.y + blueprintById[home.bp].home!.floor;
  }
  if (bp === "campfire") return heightAt(x, z) - 0.02;
  if (blueprintById[bp].inWater) { const w = waterSurfaceAt(x, z); if (w !== null) return w - (bp === "waterRamp" ? 0.02 : 0.1); }
  if (blueprintById[bp].overWater) {
    // the deck sits a little above the water it reaches over
    for (const [ox, oz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2], [3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4]]) { const w = waterSurfaceAt(x + ox!, z + oz!); if (w !== null) return w + 0.5; }
    return heightAt(x, z) + 0.2;
  } // small and low: it sits on the ground where the fire is
  const gr = siteGround(x, z, blueprintById[bp].radius);
  return blueprintById[bp].plinth ? gr.top : gr.y;
}
// where you stand inside a home with a wooden floor
function floorAt(x: number, z: number): number {
  const platform=Math.max(snowWell.floor(x,z),platformFloor(x,z,heightAt),vaultFloor(x,z,heightAt));
  let y = platform;
  // The floor can already be walked on while the walls are going up.
  // Keep the walkable ledges in sync with the paid stages and visible steps.
  for (const st of homes) {
    if (!st.s || Math.abs(x-st.x)>12 || Math.abs(z-st.z)>12) continue;
    const home = blueprintById[st.bp].home!;
    const c = Math.cos(st.rot), sn = Math.sin(st.rot), dx = x-st.x, dz = z-st.z;
    const u = Math.abs(dx*c-dz*sn), v = dx*sn+dz*c, built = visibleBuilt(st);
    if (built >= home.floorStage && u < home.w/2 + .2 && Math.abs(v) <= home.d/2 + .24) {
      y = Math.max(y, st.s.group.position.y + home.floor);
    }
    if (built >= home.stairStage) {
      const step = treadHeight(u, v, st.s.group.userData.treads ?? home.minSteps, home);
      if (step !== null) y = Math.max(y, st.s.group.position.y + step);
    }
  }
  // finished ramps and jetties: you stand on them only if you are already about that high (you came up the
  // slope or landed on top); from the ground beside a tall part, it is a wall
  for (const deck of bridges.values()) y = Math.max(y, bridgeFloor(deck, x, z, player.y));
  for (const st of decks) {
    const surface = SURFACES[st.bp];
    if (!surface || !st.s || Math.abs(x - st.x) > 5 || Math.abs(z - st.z) > 5 || !siteDone(st)) continue;
    const dx = x - st.x, dz = z - st.z, c = Math.cos(st.rot), sn = Math.sin(st.rot);
    const top = st.s.group.position.y + surface(dx * c - dz * sn, dx * sn + dz * c);
    if (top > y && player.y > top - 0.7) y = top;
  }
  return y;
}
const plantPaw = pawContact(footSurface, floorAt);
function placePaws(group: THREE.Group, feet: THREE.Group[]) {
  // Solve each sole at its animated local offset. The lower foot must
  // still reach the ground when lifting the body over the uphill foot.
  const yaw=group.rotation.y, cs=Math.cos(yaw), sn=Math.sin(yaw);
  const sy=group.scale.y;
  let raise=0;
  for (const foot of feet) {
    const {x:px,z:pz,y:contact,deck}=plantPaw(foot.position,player,cs,sn,PLAYER_SCALE);
    const forward=deck ? 0 : footSurface(px+sn*.16,pz+cs*.16)-footSurface(px-sn*.16,pz-cs*.16);
    const cross=deck ? 0 : footSurface(px+cs*.13,pz-sn*.13)-footSurface(px-cs*.13,pz+sn*.13);
    const rise=THREE.MathUtils.clamp(contact-player.y,-.32,.42);
    // Near a vertical ledge limit the gradient, so a cliff beside a
    // foot cannot pull the whole leg up the wall.
    const along=THREE.MathUtils.clamp(forward/.32,-1.25,1.25);
    const across=THREE.MathUtils.clamp(cross/.26,-1.25,1.25);
    foot.rotation.x-=THREE.MathUtils.clamp(Math.atan(along),-.7,.7);
    foot.rotation.z+=THREE.MathUtils.clamp(Math.atan(across),-.7,.7);
    const support=soleHeight(across,along,foot.rotation.x,foot.rotation.z,PLAYER_SCALE,sy);
    foot.position.y+=(rise+support)/sy-footRest;
    raise=Math.max(raise,rise);
  }
  raise=Math.min(.25,raise*.78);
  group.position.y+=raise;
  for (const foot of feet) foot.position.y-=raise/sy;
}

// the ground the ball rolls on: the land, or a built deck over it
const rollGround = (x: number, z: number) => Math.max(surfaceHeight(x, z), floorAt(x, z));
let roofOf: Site | null = null;
const cutaways = new Map<Site, ReturnType<typeof roofCutaway>>();
let cutaway: ReturnType<typeof roofCutaway> | null = null;
function prepareRoof(st: Site) {
  if (!st.s || !homes.has(st) || !siteDone(st) || cutaways.has(st)) return;
  const roof = roofCutaway(st.s);
  cutaways.set(st,roof);
  if (!renderer) return;
  // Three gathers materials synchronously, then polls the linked shaders.
  // Keep the translucent variant warm for the lifetime of the completed home.
  roof.set(.5);
  try {
    void renderer.compileAsync(st.s.group,camera,scene).catch(() => { /* first render can still compile */ });
  } finally { roof.set(0); }
}
let roomMix = 0;
function resetRoof() {
  cutaway?.set(0);
  cutaway = null;
  roofOf = null;
  roomMix = 0;
}
function updateRoofs(dt: number) {
  if (buildOpen.value) {
    buildHome.value = homeAt(player.x, player.z, 0, true);
    if (!buildHome.value) choosingFurniture.value = false;
  }
  if (!homes.size) return;
  let home: Site | null = null, target = 0;
  for (const st of homes) {
    if (Math.abs(player.x-st.x)>10 || Math.abs(player.z-st.z)>10 || !siteDone(st)) continue;
    const weight = doorwayMix(st,blueprintById[st.bp].home!,player.x,player.z);
    if (weight > target) { home = st; target = weight; }
  }
  if (home && home !== roofOf) {
    resetRoof();
    roofOf = home;
    cutaway = cutaways.get(home)!;
  }
  if (!roofOf) return;
  const limit = reduced ? 1 : dt * 2.45;
  roomMix += Math.max(-limit,Math.min(limit,target-roomMix));
  cutaway?.set(Math.min(1,roomMix*1.22));
  if (!roomMix) resetRoof();
}
function shadeOutdoorPlan(s: Structure) {
  if (!s.plan) return;
  const { x, y, z } = s.group.position;
  const snow = snowWell.packed(x,z) ? 1 : Math.max(groundLook.snowCover.value, currentSeason() === "winter" ? winterSnow(x,y) : 0);
  shadePlan(s, snow, sky.sun);
}

function refreshSite(st: Site) {
  if (!st.s) return;
  const shown = visibleBuilt(st);
  const span = blueprintById[st.bp].bridge;
  if (span) {
    const rails = shown - (st.s.pieces.length - 2);
    if (rails < 0) bridges.delete(st);
    else {
      const g = st.s.group;
      bridges.set(st, bridgeDeck({ ...span, l: g.userData.banks.l }, g.position, st.rot, g.userData.banks.slope, Math.min(rails,2)));
    }
  }
  if (st.bp==="watchFire") refreshSignal(st);
  if (st.bp === "shelf") stockShelf(st);
  if (st.bp === "gardenBed" || st.bp === "field") refreshCrop(st,Date.now());
  if (st.bp==="gardenBed" && siteDone(st)) bees.beds.add(st);
  if (st.bp==="hive" && siteDone(st)) {
    const now=Date.now();
    st.ripeAt=ripeningTime(st.ripeAt,now);
    bees.hives.add(st);
    showHoney(st,now);
  }
  if (roofOf === st) resetRoof();
  showPieces(st.s, st.built, "site", shown);
  if(st.bp==="standard")dressStandard(st);
  prepareRoof(st);
  if (!blueprintById[st.bp].furniture) shadeOutdoorPlan(st.s);
  // the walls that stand block your way
  for (const o of st.solids) removeSolid(o);
  st.solids.length = 0;
  const c = Math.cos(st.rot), sn = Math.sin(st.rot);
  st.s.pieces.forEach((p, i) => {
    if (!p.solid || i >= shown) return;
    const segs = (Array.isArray(p.solid[0]) ? p.solid : [p.solid]) as [number, number, number, number][];
    for (const [x1, z1, x2, z2] of segs) {
      if (x1 === x2 && z1 === z2) {
        const post = st.bp === "fencePlank" || st.bp === "fenceTurned";
        st.solids.push([st.x + x1 * c + z1 * sn, st.z - x1 * sn + z1 * c, post ? 0.12 : 0.26]);
        continue;
      }
      const n = Math.max(1, Math.ceil(Math.hypot(x2 - x1, z2 - z1) / 0.45));
      for (let k = 0; k <= n; k++) {
        const lx = x1 + ((x2 - x1) * k) / n, lz = z1 + ((z2 - z1) * k) / n;
        st.solids.push([st.x + lx * c + lz * sn, st.z - lx * sn + lz * c, 0.26]);
      }
    }
  });
  // a finished ramp is a wall from the ground beside it: its sides and back block you up to their own height
  if (st.bp === "ramp" && shown >= st.s.pieces.length) {
    const hw = RAMP.w / 2, hl = RAMP.l / 2, edge: [number, number, number][] = []; // x, z, how far below the deck its wall stops
    for (let lz = -hl; lz <= hl + 0.01; lz += 0.4) edge.push([-hw, lz, 0.25], [hw, lz, 0.25]);
    for (let lx = -hw + 0.4; lx <= hw - 0.39; lx += 0.4) edge.push([lx, -hl, 0.8]); // the lip: the ball arrives a little lower than its edge
    for (const [lx, lz, margin] of edge) {
      // measured from the land under each point, which is what a jump is measured from
      const wx = st.x + lx * c + lz * sn, wz = st.z - lx * sn + lz * c;
      const high = st.s.group.position.y + SURFACES.ramp!(lx * 0.98, Math.max(-hl + 0.02, Math.min(hl - 0.02, lz))) - margin - heightAt(wx, wz);
      if (high > 0.3) st.solids.push([wx, wz, 0.2, high]);
    }
  }
  for (const o of st.solids) addSolid(o);
  // a finished branch shelter lights its fire
  if ((st.bp === "shelter" || st.bp === "hearth" || st.bp === "campfire" || st.bp === "torch") && siteDone(st) && !st.fire) {
    st.fire = createFire(st.bp === "campfire" ? 0.8 : st.bp === "torch" ? 0.75 : 0.55);
    st.fire.group.userData.open = st.bp === "campfire" || st.bp === "torch"; // out in the open: heavy rain puts it out
    st.fire.group.userData.cookRange = st.bp === "torch" ? 0 : st.bp === "hearth" ? 2.2 : 2.6;
    st.fire.group.position.set(0, st.bp === "torch" ? 1.9 : 0.1, 0);
    st.s.group.add(st.fire.group);
    siteLights.add(st.fire.light);
    shelterFires.push(st.fire);
  } else if (st.fire && !siteDone(st)) {
    siteLights.remove(st.fire.light);
    st.s.group.remove(st.fire.group);
    shelterFires.splice(shelterFires.indexOf(st.fire), 1);
    st.fire = null;
  }
  if (st.bp === "shelter" && st.fire) st.fire.group.position.set(0, st.s.group.userData.fireY, SHELTER_FIRE);
  siteTick.value++;
  if (st.owner === undefined && st.built > 0) chart.visit(st.x, st.z);
}
// puts a piece in its place: a chute lies along the slope under it; the rest stand upright
function seat(g: THREE.Group, bp: BlueprintId, x: number, z: number, rot: number) {
  g.rotation.order = "YXZ";
  if (bp === "pen") return seatPen(g,x,z,rot,heightAt);
  if (bp === "field") return seatField(g,x,z,rot,heightAt);
  if (bp === "fountain") return seatFountain(g,x,z,rot,heightAt);
  if (bp === "well") return seatWell(g,x,z,rot,heightAt);
  if (bp === "gardenBed") return seatGarden(g,x,z,rot,heightAt);
  if (bp === "chute") {
    const s = Math.sin(rot), c = Math.cos(rot), half = CHUTE.l / 2;
    const a = heightAt(x + s * half, z + c * half), b = heightAt(x - s * half, z - c * half);
    g.position.set(x, (a + b) / 2, z);
    g.rotation.set(-Math.atan2(a - b, CHUTE.l), rot, 0);
    return;
  }
  if (blueprintById[bp].drape) {
    const gy = heightAt(x, z), c = Math.cos(rot), s = Math.sin(rot);
    g.position.set(x, gy, z);
    g.rotation.set(0, rot, 0);
    if (blueprintById[bp].steps) {
      // the flight climbs towards whichever end is higher; each tread goes level, at the height of the ground at its uphill edge
      const h = blueprintById[bp].half![0], up = heightAt(x + c * h, z - s * h) >= heightAt(x - c * h, z + s * h) ? 1 : -1;
      g.scale.x = up;
      g.traverse((o) => { const lx = o.userData.sitX as number | undefined; if (lx !== undefined) o.position.y = heightAt(x + lx * up * c, z - lx * up * s) - gy + 0.02; });
      return;
    }
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh || !mesh.userData.drape) return;
      drapePath(mesh,x,z,rot,gy,heightAt);
    });
    return;
  }
  if (blueprintById[bp].attaches) {
    const host = hostOf(x, z, rot);
    // level with the home's floor, and never buried: where the ground in front is higher, the deck sits on it
    g.position.set(x, host?.s ? Math.max(host.s.group.position.y + blueprintById[host.bp].home!.floor - .13, heightAt(x, z) - 0.03) : baseY(bp, x, z), z);
    g.rotation.set(0, rot, 0);
    return;
  }
  const { half: run, bridge } = blueprintById[bp];
  if (bridge) {
    if (g.userData.banks && g.position.x === x && g.position.z === z && g.rotation.y === rot) return;
    const bank = fitBanks(bridge, x, z, rot, surfaceHeight);
    const scale = bank.l / bridge.l;
    g.userData.banks = bank;
    g.position.set(x,bank.y,z);
    g.rotation.set(0,rot,0);
    g.matrixAutoUpdate = false;
    g.matrix.makeRotationY(rot).multiply(SHEAR.set(scale,0,0,0, bank.slope*scale,1,0,0, 0,0,1,0, 0,0,0,1)).setPosition(x,bank.y,z);
    g.matrixWorldNeedsUpdate = true;
    seatPiers(g, surfaceHeight);
    return;
  }
  if (run) {
    // a fence or wall run follows the ground: each end sits at its own height and the uprights stay upright (a shear, not a tilt)
    const c = Math.cos(rot), s = Math.sin(rot), h = run[0];
    const a = surfaceHeight(x + c * h, z - s * h), b = surfaceHeight(x - c * h, z + s * h);
    g.position.set(x, (a + b) / 2, z);
    g.rotation.set(0, rot, 0);
    g.matrixAutoUpdate = false;
    g.matrix.makeRotationY(rot).multiply(SHEAR.set(1, 0, 0, 0, (a - b) / (2 * h), 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)).setPosition(x, (a + b) / 2, z);
    g.matrixWorldNeedsUpdate = true;
    return;
  }
  const home = blueprintById[bp].home;
  if (home) {
    // Reuse the survey while the pointer is still, including confirmation.
    if (g.userData.ground && g.position.x === x && g.position.z === z && g.rotation.y === rot) return;
    const ground = homeGround(home, x, z, rot, heightAt);
    g.userData.ground = ground;
    underpinHome(g, home, ground.drop);
    g.position.set(x, ground.y, z);
    g.rotation.set(0, rot, 0);
    fitEntrance(g, heightAt, home);
    return;
  }
  g.position.set(x, baseY(bp, x, z), z);
  g.rotation.set(0, rot, 0);
  if (bp === "shelter") seatShelterFire(g, heightAt);
}
const SHEAR = new THREE.Matrix4();
// pieces that stand in a river line up with it: the ramp faces downstream, a gate goes across
function riverSeat(bp: BlueprintId, x: number, z: number): { x: number; z: number; rot: number } | null {
  const how = blueprintById[bp].inWater;
  const span = blueprintById[bp].bridge;
  if (span) {
    // a bridge goes to the middle of the nearest river and lies across it
    const rv = nearestRiver(x, z, span.l / 2 + 3);
    return rv ? { x: rv.x + rv.fz * rv.u, z: rv.z - rv.fx * rv.u, rot: Math.atan2(rv.fx, rv.fz) } : null; // the centre line: `rv.x` is where you stand across it
  }
  if (!how || waterSurfaceAt(x, z) === null) return null;
  const rv = nearestRiver(x, z, 7);
  if (!rv) return null;
  if (bp === "waterRamp") {
    // all of it in the water: no nearer the bank than its own half width
    const u = Math.max(-1, Math.min(1, rv.u / Math.max(0.01, Math.abs(rv.u)))) * Math.min(Math.abs(rv.u), Math.max(0, rv.halfW - WATER_RAMP.w / 2 - 0.5)) - rv.u;
    return { x: rv.x - rv.fz * u, z: rv.z + rv.fx * u, rot: Math.atan2(-rv.fx, -rv.fz) };
  }
  return { x: rv.x + rv.fz * rv.u, z: rv.z - rv.fx * rv.u, rot: Math.atan2(rv.fx, rv.fz) }; // a gate: in the middle of the river
}
// Read the existing collection, including old saves, in pickup order. No
// additional quest state or per-frame scans. Visitors keep their own library.
const shelfColors = computed(() => {
  const hues = new Map(outNodes.value.map(node => [node.id, ZONES.find(zone => zone.slug === node.categorySlug)?.color]));
  return [...found.value].map(id => hues.get(id)).filter((color): color is string => !!color);
});
let books: ReturnType<typeof libraryBooks> | undefined;
function stockShelf(st: Site) {
  if (st.owner || !st.s || st.bp !== "shelf") return;
  const frame = st.s.pieces[0]!.obj;
  const old = frame.getObjectByName("Collected volumes");
  if (old) frame.remove(old);
  if (!siteDone(st) || !shelfColors.value.length) return;
  books ??= libraryBooks(shelfColors.value);
  const copy = new THREE.Mesh(books.geometry, books.material);
  copy.name = books.name;
  copy.userData.real = copy.material;
  copy.castShadow = copy.receiveShadow = true;
  frame.add(copy);
}
watch(shelfColors, () => {
  books?.geometry.dispose();
  books = undefined;
  for (const st of sites) if (st.bp === "shelf") stockShelf(st);
});
const keepsake=travelCover();
function dressBed(st:Site) {
  if(st.bp!=="bed" || st.owner || !st.s) return;
  dressBlanket(st.s);
}
function dressBlanket(structure: Structure) {
  const cloth=structure.group.getObjectByName("Woven blanket") as THREE.Mesh|undefined;
  if(!cloth) return;
  const mat=keepsake(excursions.filter(trip=>visited.value.has(trip.zone)).map(trip=>textiles[trip.zone]));
  if(cloth.material===cloth.userData.real)cloth.material=mat;
  cloth.userData.real=mat;
}
function dressLoom(st:Site) {
  const panel=st.s?.group.getObjectByName("Excursion weave");
  if(!panel || st.owner!==undefined)return;
  const map=panel.userData.real.map as THREE.DataTexture;
  paintCloth(map,excursions.filter(t=>visited.value.has(t.zone)).map(t=>textiles[t.zone]),true);
}
watch(()=>visited.value.size,()=>{for(const st of sites)if(st.bp==="loom")dressLoom(st);});

type Kite=ReturnType<typeof makeKite>;
let lookoutKite: Kite | undefined;
const flying=new Map<Site,{art:Kite;pattern:string;start:number}>();
function removeKite(st:Site){
  flying.get(st)?.art.dispose();
  flying.delete(st);
}
function dressStandard(st:Site,launch=false){
  if(!st.s || st.bp!=="standard")return;
  let key=flagPattern(st.pattern);
  if(st.owner===undefined) {
    if(!wardrobe.value.some(o=>o.zone===key))key="";
    if(!visited.value.has(windPattern))st.kite=false;
  }
  st.pattern=key;
  const flag=st.s.pieces[1]!.obj;
  paintCloth(flag.userData.real.map,[fabric(key)]);
  const old=flying.get(st);
  if(!siteDone(st) || st.kite!==true) { removeKite(st); return; }
  if(old?.pattern===key)return;
  removeKite(st);
  const art=makeKite(fabric(key));
  art.mesh.position.y=3.79;
  st.s.group.add(art.mesh);
  flying.set(st,{art,pattern:key,start:launch?time:time-2});
}
function flutter(t:number) {
  clothTime.value=t;
  if(lookoutKite){
    const sail=lookoutKite.mesh;
    sail.visible=!inside.value && (player.x-rim.x)**2+(player.z-rim.z)**2 < 250**2;
    if(sail.visible)lookoutKite.update(t);
  }
  for(const [st,{art,start}] of flying){
    art.mesh.visible=!inside.value && (player.x-st.x)**2+(player.z-st.z)**2 < 185**2;
    if(!art.mesh.visible)continue;
    const rise=THREE.MathUtils.smoothstep(t-start,0,1.35);
    art.mesh.scale.setScalar(.24+.54*rise);
    art.update(t+st.x,.31+.69*rise);
  }
}
function dressFishStand(st: Site) {
  if (st.bp!=="fishStand" || !st.s) return;
  const reliefs=st.s.pieces[1]!.obj;
  if (reliefs instanceof THREE.Group) dressStand(reliefs,st.owner !== undefined ? [] : journal.specimens);
}
watch(()=>journal.specimens.length,()=>{for(const st of sites)dressFishStand(st);});
function addSite(st: Site, s?: Structure) {
  if(st.bp==="field")st.field=readField(st.field);
  else delete st.field;
  st.s = s || buildStructure(st.bp, buildMaterials(),st.field);
  if(st.field && !siteDone(st)) paintField(st.s.group,st.field,"flower",false);
  if (blueprintById[st.bp].home) homes.add(st);
  if (st.bp === "pen") pens.add(st);
  if (SURFACES[st.bp]) decks.add(st);
  if(st.bp==="loom") dressLoom(st);
  if(st.bp==="fountain" && st.owner===undefined) displayRecord(st.s.group,skipBest.value);
  dressFishStand(st);
  if (st.bp === "lanternPost") {
    const lamp = st.s.group.getObjectByProperty("isPointLight", true);
    const lens = st.s.group.getObjectByName("Lantern glass");
    if (lamp instanceof THREE.PointLight && lens instanceof THREE.Mesh) {
      // The material currently worn by a moving preview may be a ghost.
      st.lamp = { source: lamp, pane: lens.userData.real };
      lightPost(lamp, st.lamp.pane, sky.sun, st.aqua === true);
      siteLights.add(lamp);
    }
  }
  dressBed(st);
  seat(st.s.group, st.bp, st.x, st.z, st.rot);
  if (!st.s.group.parent) scene.add(st.s.group);
  refreshSite(st);
}
function restoreSites() {
  // homes first: furniture stands on their floor
  for (const st of sites) if (!st.s && !blueprintById[st.bp].furniture) addSite(st);
  for (const st of sites) if (!st.s) addSite(st);
}
/* ---------- placing tools: snap, fine turn, distance, move and undo ---------- */
let placeDist = 0; // metres further (or nearer) than the usual spot in front of you
const snapOn = ref(true);
const snapped = ref(false); // right now the piece is held against another one
const doneNear = shallowRef<Site | null>(null); // a finished piece of yours right beside you: it can be moved or undone
const undoAsk = ref(""); // the site whose "undo" was pressed once: the second press does it
let movingFrom: SiteLite | null = null; // the piece being moved: where it was, to put it back on cancel
let roomEdit: Site | null = null;
const aim = new THREE.Vector2();
const aimRay = new THREE.Raycaster();
const aimPlane = new THREE.Plane(new THREE.Vector3(0,1,0));
const hit = new THREE.Vector3();
let placePointer = -1;
let outdoorGrip: ReturnType<typeof grabStructure> | undefined;
let fineAim = false;
function toggleSnap() {
  if (!placing.value || blueprintById[placing.value].bridge || blueprintById[placing.value].attaches) return;
  fineAim = false;
  snapOn.value = !snapOn.value;
}
function slideBridge(distance: number) {
  if (!placing.value) return;
  const river = riverSeat(placing.value,placeAt.x,placeAt.z);
  if (!river) { say("Acosta’t a la riba del riu."); return; }
  const x = river.x + distance*Math.sin(river.rot), z = river.z + distance*Math.cos(river.rot);
  if (Math.hypot(x-player.x,z-player.z) > blueprintById[placing.value].radius+8) {
    say("Acosta’t al tram on vols fer el pont.");
    return;
  }
  aim.set(x,z);
  updatePlacing();
}
function changeWall(direction: number) {
  const host = snapped.value && hostOf(placeAt.x,placeAt.z,placeAt.rot);
  if (!host) return;
  const half = blueprintById[host.bp].wallHalf!;
  const side = Math.round((placeAt.rot-host.rot)*2/Math.PI) + direction;
  const angle = host.rot + side*Math.PI/2;
  const distance = (side % 2 ? half[0] : half[1]) + PORCH.d/2;
  aim.set(host.x+distance*Math.sin(angle),host.z+distance*Math.cos(angle));
  updatePlacing();
  viewSite(true);
}
const grip = new THREE.Vector2();
function aimAtPointer(e:PointerEvent) {
  const rect = canvasEl.value!.getBoundingClientRect();
  const uv = new THREE.Vector2((e.clientX-rect.left)*2/rect.width-1, 1-(e.clientY-rect.top)*2/rect.height);
  aimRay.setFromCamera(uv, camera);
}
function roomFloorHit() {
  if (!roomEdit?.s) return false;
  aimPlane.constant = -roomEdit.s.group.position.y - blueprintById[roomEdit.bp].home!.floor;
  return !!aimRay.ray.intersectPlane(aimPlane, hit);
}
// Keep the point grabbed on the tabletop (or its marker) under the cursor.
function holdFurniture(e: PointerEvent, x: number, z: number) {
  grip.set(0,0);
  aimAtPointer(e);
  if (roomFloorHit()) grip.set(x-hit.x,z-hit.z);
}
function aimAtFloor(e: PointerEvent) {
  if (!canvasEl.value || !placing.value) return;
  fineAim=false;
  aimAtPointer(e);
  if (roomEdit?.s) {
    if (roomFloorHit()) aim.set(hit.x+grip.x, hit.z+grip.y);
  } else if (outdoorGrip) {
    const next = outdoorGrip(aimRay.ray.direction, player, blueprintById[placing.value].radius + 8);
    aim.set(next.x, next.z);
  } else {
    // March only while pointing at the landscape. Refine the first crossing on a slope.
    const ray = aimRay.ray;
    for (let t=.25; t<90; t+=.35) {
      ray.at(t,hit);
      if (hit.y > surfaceHeight(hit.x,hit.z)) continue;
      let lo=t-.35, hi=t;
      for(let k=0;k<8;k++){
        const mid=(lo+hi)/2;
        ray.at(mid,hit);
        if(hit.y > surfaceHeight(hit.x,hit.z)) lo=mid; else hi=mid;
      }
      const dx=hit.x-player.x, dz=hit.z-player.z;
      const scale=Math.min(1,(blueprintById[placing.value].radius+8)/Math.max(.001,Math.hypot(dx,dz)));
      aim.set(player.x+dx*scale, player.z+dz*scale);
      break;
    }
  }
  updatePlacing();
}
function pushPlacing(d: number) {
  if(Number.isFinite(aim.x)){
    const dx=aim.x-player.x,dz=aim.y-player.z;
    const distance=Math.hypot(dx,dz);
    const reach=placing.value ? blueprintById[placing.value].radius+8 : 8;
    const scale=THREE.MathUtils.clamp(distance+d,.3,reach)/Math.max(.001,distance);
    aim.set(player.x+dx*scale,player.z+dz*scale);
  } else placeDist = Math.min(8, Math.max(-1.2, placeDist + d));
}
// Bridge lengths depend on the banks. Only cache dimensions shared by all sites.
const halfOf = new Map<BlueprintId, [number, number]>();
function footprint(id: BlueprintId, built?: Structure): [number, number] {
  if(id==="field")return fieldHalf(built?.group.userData.field || draftField);
  const bridge = blueprintById[id].bridge;
  if (bridge) return [(built?.group.userData.banks?.l ?? bridge.l) / 2, bridge.w / 2];
  let h = halfOf.get(id) ?? blueprintById[id].half;
  if (!h) {
    const model = built ?? buildStructure(id, buildMaterials());
    const g = model.group;
    if (blueprintById[id].home) h = cabinHalf(g);
    else {
      const pos = g.position.clone(), rotation = g.quaternion.clone();
      g.position.set(0, 0, 0); g.rotation.set(0, 0, 0); g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(g);
      g.position.copy(pos); g.quaternion.copy(rotation); g.updateMatrixWorld(true);
      h = [Math.max(Math.abs(b.min.x), Math.abs(b.max.x)), Math.max(Math.abs(b.min.z), Math.abs(b.max.z))];
    }
    if (!built) model.dispose();
    halfOf.set(id, h);
  }
  return h;
}
// hold the piece against the nearest one: same direction (or a quarter turn), side by side, centred or flush at a corner
// the home a porch at (x, z, rot) leans on: the one right behind it
function hostOf(x: number, z: number, rot: number): Site | null {
  return homeAt(x - Math.sin(rot) * (PORCH.d / 2 + 1), z - Math.cos(rot) * (PORCH.d / 2 + 1), 0);
}
// a porch goes to the nearest wall of the nearest home of yours: centred on the door wall, free to slide along the others
function attachPlacing(): boolean {
  let host: Site | null = null, bd = Infinity;
  for (const o of sites) {
    const wh = blueprintById[o.bp].wallHalf;
    if (!wh || o.owner || !o.s || !siteDone(o)) continue;
    const d = Math.hypot(placeAt.x - o.x, placeAt.z - o.z);
    if (d < bd && d < Math.max(wh[0], wh[1]) + PORCH.d + 4) { bd = d; host = o; }
  }
  if (!host) return false;
  const [hx, hz] = blueprintById[host.bp].wallHalf!;
  const c = Math.cos(host.rot), sn = Math.sin(host.rot), dx = placeAt.x - host.x, dz = placeAt.z - host.z;
  let lx = dx * c - dz * sn, lz = dx * sn + dz * c, turn = 0;
  const slide = (v: number, half: number) => Math.max(-Math.max(0, half - PORCH.w / 2), Math.min(Math.max(0, half - PORCH.w / 2), v));
  if (Math.abs(lz) - hz > Math.abs(lx) - hx) {
    turn = lz > 0 ? 0 : Math.PI;
    lx = lz > 0 ? 0 : slide(lx, hx); // the door is in the middle of the front wall
    lz = Math.sign(lz) * (hz + PORCH.d / 2);
  } else {
    turn = lx > 0 ? Math.PI / 2 : -Math.PI / 2;
    lz = slide(lz, hz);
    lx = Math.sign(lx) * (hx + PORCH.d / 2);
  }
  placeAt.x = host.x + lx * c + lz * sn; placeAt.z = host.z - lx * sn + lz * c; placeAt.rot = host.rot + turn;
  return true;
}
function snapPlacing(bp: (typeof BLUEPRINTS)[number]): boolean {
  let best: Site | null = null, bd = Infinity;
  for (const o of sites) {
    if (blueprintById[o.bp].furniture || !!blueprintById[o.bp].flat !== !!bp.flat) continue; // paths join paths; the rest, the rest
    const d = Math.hypot(placeAt.x - o.x, placeAt.z - o.z);
    if (d < bd && d < blueprintById[o.bp].radius + bp.radius + 3) { bd = d; best = o; }
  }
  if (!best) return false;
  const mh = footprint(bp.id), th = footprint(best.bp, best.s ?? undefined);
  const k = Math.round((placeAt.rot - best.rot) / (Math.PI / 2));
  const odd = Math.abs(k) % 2 === 1, hw = odd ? mh[1] : mh[0], hd = odd ? mh[0] : mh[1];
  const c = Math.cos(best.rot), sn = Math.sin(best.rot), dx = placeAt.x - best.x, dz = placeAt.z - best.z;
  let lx = dx * c - dz * sn, lz = dx * sn + dz * c;
  const gx = Math.abs(lx) - (th[0] + hw), gz = Math.abs(lz) - (th[1] + hd);
  // two runs (fences, walls, paths, gateways) meeting end to end line up even from further off: that is what they are for
  const runs = !!bp.half && !!blueprintById[best.bp].half && !odd;
  const align = (v: number, t: number, m: number, wide = false) => { let out = v, near = 0.7; if (wide && Math.abs(v) < 1.7) return 0; for (const cand of [0, t - m, m - t]) if (Math.abs(v - cand) < near) { near = Math.abs(v - cand); out = cand; } return out; };
  if (gx > gz) { if (gx > 2.6) return false; lx = Math.sign(lx || 1) * (th[0] + hw); lz = align(lz, th[1], hd, runs); }
  else { if (gz > 2.6) return false; lz = Math.sign(lz || 1) * (th[1] + hd); lx = align(lx, th[0], hw); }
  placeAt.x = best.x + lx * c + lz * sn; placeAt.z = best.z - lx * sn + lz * c; placeAt.rot = best.rot + k * (Math.PI / 2);
  return true;
}
// a finished piece, put in place at once (a moved piece, or one put back)
function restoreSite(l: SiteLite) {
  const st: Site = { ...l, s: null, solids: [], fire: null };
  sites.push(st);
  addSite(st);
  selectWork(st);
}
function blocked(st: Site): string {
  const bp = blueprintById[st.bp];
  if (bp.home && sites.some((o) => blueprintById[o.bp].furniture && Math.hypot(o.x - st.x, o.z - st.z) < bp.radius)) return "Treu primer els mobles de dins.";
  if (bp.home && sites.some((o) => blueprintById[o.bp].attaches && hostOf(o.x, o.z, o.rot) === st)) return "Treu primer el porxo.";
  if (st.bp === "pen" && fauna.some((f) => f.pen === st.id)) return "Treu primer els animals del tancat.";
  return "";
}
// Use the very same overhead view for picking an existing item and placing it.
function frameRoom(room: Site, view: THREE.PerspectiveCamera, height = window.innerHeight) {
  const size = blueprintById[room.bp].home!;
  // The controls live beside a wide view, below a narrow one. Both
  // picking and placement must project to exactly the same screen point.
  const stacked = view.aspect < 4/3;
  const inset = stacked ? Math.min(.38,190/Math.max(1,height)) : 0;
  const reach = Math.max((size.d + 2.4) / (1-inset), (size.w + 1.6) / view.aspect) / (1.54 * Math.tan(view.fov * Math.PI / 360));
  const h = room.s!.group.position.y;
  const shift = inset * reach * Math.tan(view.fov * Math.PI / 360);
  const x = room.x + Math.sin(room.rot) * shift, z = room.z + Math.cos(room.rot) * shift;
  view.position.set(x + Math.sin(room.rot) * reach * .21, h + reach, z + Math.cos(room.rot) * reach * .21);
  view.lookAt(x, h, z);
}
const roomAspect = ref(1), roomHeight = ref(1);
const moveTargets = computed(() => {
  const room = buildHome.value;
  if (!choosingFurniture.value || !room?.s) return [];
  const view = camera.clone();
  view.aspect = roomAspect.value;
  view.updateProjectionMatrix();
  frameRoom(room, view, roomHeight.value);
  view.updateMatrixWorld();
  const counts = new Map<BlueprintId, number>();
  return roomFurniture.value.map(site => {
    const pos = new THREE.Vector3(site.x, site.s!.group.position.y + .4, site.z).project(view);
    const n = (counts.get(site.bp) || 0) + 1;
    counts.set(site.bp, n);
    const label = "Mou " + blueprintById[site.bp].name + " " + n + (siteDone(site) ? "" : " (en obres)");
    return {site, label, left: (1 + pos.x) * 50 + "%", top: (1 - pos.y) * 50 + "%"};
  });
});
function chooseFurniture() {
  roomAspect.value = camera.aspect;
  roomHeight.value = window.innerHeight;
  choosingFurniture.value = true;
  nextTick(() => document.querySelector<HTMLButtonElement>(".game__move-target")?.focus({preventScroll:true}));
}
function moveFurniture(st: Site, e?: PointerEvent) {
  if (e && (!e.isPrimary || e.button !== 0)) return;
  if (choosingFurniture.value && roomFurniture.value.includes(st) && homeAt(player.x, player.z, 0, true) === buildHome.value) {
    moveSite(st);
    // Hand this gesture directly to the preview. A tap selects, a drag
    // positions it, and only explicit confirmation commits the change.
    if (e && movingFrom?.id === st.id) {
      placePointer = e.pointerId;
      holdFurniture(e,st.x,st.z);
      canvasEl.value?.setPointerCapture(e.pointerId);
    }
  }
}
function pickFurnitureAt(e: PointerEvent) {
  aimAtPointer(e);
  let nearest: Site | null = null, distance = Infinity;
  for (const site of roomFurniture.value) {
    const first = aimRay.intersectObject(site.s!.group, true)[0];
    if (first && first.distance < distance) { nearest = site; distance = first.distance; }
  }
  if (nearest) moveFurniture(nearest, e);
}
function moveSite(st: Site) {
  if (cooking.value || sleeping.value || st.owner || !sites.includes(st)) return;
  if (blueprintById[st.bp].furniture && homeAt(st.x, st.z, 0, true) !== homeAt(player.x, player.z, 0, true)) {
    say("Entra a casa per moure el moble.");
    return;
  }
  const why = blocked(st);
  if (why) { say(why); return; }
  stopWork();
  const from = siteRecord(st);
  dropSite(st);
  doneNear.value = null;
  if(from.field)draftField=readField(from.field);
  startPlacing(from.bp, true);
  movingFrom = from;
  if(from.bp==="standard" && placeStruct) paintCloth(placeStruct.pieces[1]!.obj.userData.real.map,[fabric(from.pattern)]);
  // Moving an existing site starts at its saved pose, including outdoors.
  aim.set(from.x, from.z);
  fineAim = true;
  placeAt.turn = placeTurnGoal = from.rot - (roomEdit?.rot ?? (player.dir + Math.PI));
  updatePlacing();
  if (siteOverview.value) viewSite(true);
}
function undoSite(st: Site) {
  const why = blocked(st);
  if (why) { say(why); return; }
  if (undoAsk.value !== st.id) { undoAsk.value = st.id; return; }
  undoAsk.value = "";
  const back: Record<string, number> = {};
  for (const pc of st.s?.pieces.slice(0, st.built) ?? []) { haveOf(pc.needs).value += pc.qty; back[pc.needs] = (back[pc.needs] || 0) + pc.qty; }
  dropSite(st);
  doneNear.value = null;
  say(`Desfet. Recuperes ${Object.entries(back).map(([m, n]) => matText(m as Parameters<typeof matText>[0], n)).join(", ") || "el lloc"}.`);
  saveGame();
  shareSites();
}
// Four corners show the clearance and the triangle marks the front. Keep
// the actual wood and upholstery visible while arranging a furnished room.
function makeGuide(home: boolean, span?: (typeof BLUEPRINTS)[number]["bridge"]) {
  const geo = new THREE.BufferGeometry();
  const outline = span ? bridgeMarks(span,true) : home ? placementMarks(true, true) : [];
  const points = [...outline, ...(span ? bridgeMarks(span) : placementMarks(home))];
  geo.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  if (outline.length) {
    const tint = new Float32Array(points.length).fill(1);
    tint.fill(.028, 0, outline.length);
    geo.setAttribute("color", new THREE.BufferAttribute(tint, 3));
  }
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({vertexColors:!!outline.length, side:THREE.DoubleSide, toneMapped:false, transparent:true, depthTest:false, depthWrite:false}));
  mesh.renderOrder = 100;
  mesh.userData.noAO = true;
  return mesh;
}
let roomGuide: ReturnType<typeof makeGuide> | undefined;
let plotGuide: ReturnType<typeof makeGuide> | undefined;
let bridgeGuide: ReturnType<typeof makeGuide> | undefined;
function guideBridge(group: THREE.Group, span: NonNullable<(typeof BLUEPRINTS)[number]["bridge"]>, blocked: boolean) {
  if (!bridgeGuide || bridgeGuide.userData.span !== span) {
    bridgeGuide?.removeFromParent();
    bridgeGuide?.geometry.dispose();
    bridgeGuide?.material.dispose();
    bridgeGuide = makeGuide(false, span);
    bridgeGuide.userData.span = span;
    bridgeGuide.matrixAutoUpdate = false;
  }
  if (!bridgeGuide.parent) scene.add(bridgeGuide);
  bridgeGuide.matrix.copy(group.matrix);
  bridgeGuide.matrixWorldNeedsUpdate = true;
  bridgeGuide.material.color.setHex(blocked ? 0xff7357 : 0xffd381);
}
const blockers: Solid[] = [];
const ringMatrix = new THREE.Matrix4();
function makeRings() {
  const geo = new THREE.RingGeometry(.69, 1, 36, 3).rotateX(-Math.PI/2);
  const colors = new THREE.BufferAttribute(new Float32Array(geo.attributes.position!.count * 3), 3);
  const palette = [0x421916, 0xfff0cc, 0xff663d, 0x421916].map(c => new THREE.Color(c));
  for (let i=0; i<colors.count; i++) {
    const c = palette[Math.floor(i/37)]!;
    colors.setXYZ(i,c.r,c.g,c.b);
  }
  geo.setAttribute("color",colors);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({
    vertexColors:true, toneMapped:false, transparent:true, depthTest:false, depthWrite:false,
  }), 12);
  mesh.name = "Plot obstacles";
  mesh.frustumCulled = false;
  mesh.renderOrder = 101;
  mesh.userData.noAO = true;
  return mesh;
}
let plotRings: ReturnType<typeof makeRings> | undefined;
function markBlockers() {
  if (!blockers.length) { plotRings?.removeFromParent(); return; }
  const rings = plotRings ??= makeRings();
  if (!rings.parent) scene.add(rings);
  rings.count = Math.min(blockers.length, rings.instanceMatrix.count);
  for (let i=0; i<rings.count; i++) {
    const [x,z,r] = blockers[i]!;
    const size = Math.max(.56, r+.27);
    rings.setMatrixAt(i, ringMatrix.makeScale(size,1,size).setPosition(x,surfaceHeight(x,z)+.08,z));
  }
  rings.instanceMatrix.needsUpdate = true;
}
function guidePlacement(group: THREE.Group, half: [number, number], blocked: boolean, home: boolean) {
  const guide = home ? (plotGuide ??= makeGuide(true)) : (roomGuide ??= makeGuide(false));
  if (!guide.parent) scene.add(guide);
  guide.position.copy(group.position);
  guide.position.y += .035;
  guide.rotation.copy(group.rotation);
  guide.scale.set(half[0] + .07, 1, half[1] + .07);
  guide.material.color.setHex(blocked ? 0xff7357 : 0xffd381);
}
watch(arrangingFurniture, active => { if (!active) roomGuide?.removeFromParent(); }, {flush:"sync"});
watch(siteOverview, active => {
  if (!active) {
    if(!arrangingFurniture.value)roomGuide?.removeFromParent();
    plotGuide?.removeFromParent();
    bridgeGuide?.removeFromParent();
    plotRings?.removeFromParent();
  }
}, {flush:"sync"});
function findFurnitureSpace(silent = false) {
  const room = roomEdit, id = placing.value;
  if (!room || !id || !blueprintById[id].furniture) return;
  const items = sites.filter(st => blueprintById[st.bp].furniture && Math.hypot(st.x-room.x,st.z-room.z) < 10)
    .map(st => ({ x:st.x, z:st.z, rot:st.rot, half:footprint(st.bp) }));
  const goal = { ...placeAt, rot:room.rot + placeTurnGoal };
  const free = suggestFurniture(room,blueprintById[room.bp].home!,goal,footprint(id),items);
  if (!free) {
    if (!silent) say("Prova de girar el moble o moure’n un altre.");
    return;
  }
  aim.set(free.x,free.z);
  fineAim = true;
  placeAt.turn = placeTurnGoal = free.rot-room.rot;
  updatePlacing();
}
const findingPlot = ref(false);
const canSuggestPlace = computed(() => {
  if (!placing.value || !placeWhy.value || mounted.value) return false;
  const bp = blueprintById[placing.value];
  return !!(bp.furniture || bp.home || bp.bridge);
});
function suggestPlace() {
  if (arrangingFurniture.value) findFurnitureSpace();
  else void findPlot();
}
let plotRequest = 0;
// Use exactly the same checks as confirmation. Never move or rebuild the
// visible structure while probing, and yield between batches on slower GPUs.
async function findPlot() {
  const id = placing.value;
  if (!id || !placeStruct || findingPlot.value) return;
  const bp = blueprintById[id];
  if (!bp.home && !bp.bridge) return;
  const start = { ...placeAt }, ticket = ++plotRequest;
  const reach = bp.radius + 2.15;
  findingPlot.value = true;
  try {
    let since = performance.now();
    for (const point of plotCandidates(start, !!bp.bridge)) {
      if (performance.now() - since > 2) {
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        if (ticket !== plotRequest || placing.value !== id || placePointer >= 0 || !placeWhy.value ||
            Math.hypot(start.x-placeAt.x,start.z-placeAt.z) > .001 || Math.abs(start.rot-placeAt.rot) > .001) return;
        since = performance.now();
      }
      const pose = bp.bridge ? riverSeat(id,point.x,point.z) : point;
      if (!pose || Math.hypot(pose.x-player.x,pose.z-player.z) > reach) continue;
      if (placeProblem(bp,pose.x,pose.z,pose.rot)) continue;
      aim.set(point.x,point.z);
      fineAim = true;
      placeAt.turn = placeTurnGoal = pose.rot - player.dir - Math.PI;
      updatePlacing();
      viewSite(true);
      return;
    }
    say(bp.bridge ? "Prova un altre tram de riu." : "Prova una clariana més ampla o amb menys pendent.");
  } finally {
    if (ticket === plotRequest) findingPlot.value = false;
  }
}
let workHintTimer: typeof noticeTimer;
function startPlacing(id: BlueprintId, moving = false) {
  if (id==="watchFire" && signals.value!==3 && !moving) return;
  if (id==="oven" && !granary.oven && !moving) return;
  if (id==="icebox" && !icePlan.value && !moving) return;
  if (id==="boardwalk" && !sawBest.value && !moving) return;
  // A hint for the previous site can point to controls that are now hidden.
  if (workHintTimer !== undefined && noticeTimer === workHintTimer) {
    clearTimeout(workHintTimer);
    notice.value = "";
  }
  workHintTimer = undefined;
  buildOpen.value = false;
  cancelPlace();
  // A walk target or the final eased step can move the preview just
  // enough to invalidate a search after the player has stopped.
  player.goal = null;
  stepVelocity.x = stepVelocity.z = 0;
  placing.value = id;
  fineAim=false;
  aim.set(NaN,NaN);
  roomEdit = blueprintById[id].furniture ? homeAt(player.x,player.z,-.2,true) : null;
  placeAt.turn = 0; placeTurnGoal = 0; placeDist = 0;
  placeStruct = buildStructure(id, buildMaterials(),draftField);
  if (id === "bed") dressBlanket(placeStruct);
  footprint(id, placeStruct);
  scene.add(placeStruct.group);
  placeWhy.value = "?";
  if (roomEdit && !moving) {
    // Only search when the preview opens. Never move a piece away from the
    // player's pointer, even if a different location would be valid.
    const { x, z, rot, bp } = roomEdit;
    const { w, d } = blueprintById[bp].home!;
    const c = Math.cos(rot), sn = Math.sin(rot);
    for (const [u, v] of [[0,-1],[-1,-1],[1,-1],[-1,0],[1,0],[-1,1],[1,1],[0,0]] as const) {
      aim.set(x + (u*w*c + v*d*sn)/2, z + (v*d*c - u*w*sn)/2);
      updatePlacing();
      if (!placeWhy.value) return;
    }
    findFurnitureSpace(true);
    return;
  }
  updatePlacing();
  viewSite(!!blueprintById[id].home || id==="field");
}
function viewSite(active: boolean) {
  overheadSite.value = active;
  if (active) siteOffset.set(placeAt.x - player.x, placeAt.z - player.z);
}
// Frame the plot once. Tracking the dragged preview would move the ground
// under the pointer. The camera can still orbit the plot with Shift.
function frameSite(view: THREE.PerspectiveCamera, id: BlueprintId, dt: number) {
  const radius = blueprintById[id].radius;
  // Leave room for the full downhill stair flight, even after a quarter turn.
  const size = (id === "cabin" || id==="tileCabin") ? 9.25 : id === "house" ? 11 : Math.max(4, radius + 1.4);
  // A far tap must not strand the model under the controls. Keep the camera
  // fixed under an active drag and allow room for small keyboard adjustments.
  if (placePointer < 0) {
    const dx = placeAt.x-player.x-siteOffset.x, dz = placeAt.z-player.z-siteOffset.y;
    const distance = Math.hypot(dx,dz);
    if (distance > 1) {
      const t = (1-1/distance) * (reduced ? 1 : Math.min(1, dt*12));
      siteOffset.x += dx*t; siteOffset.y += dz*t;
    }
  }
  const inset = view.aspect < 4/3 ? Math.min(.38, 210 / Math.max(1, window.innerHeight)) : 0;
  const half = Math.tan(view.fov * Math.PI / 360);
  const distance = size / (half * Math.min(.82 * view.aspect, .82 * (1 - inset))) + size * .5;
  const x = player.x + siteOffset.x, z = player.z + siteOffset.y;
  const y = surfaceHeight(x, z) + .25 * radius;
  const sx = Math.sin(azimuth), sz = Math.cos(azimuth);
  const shift = inset * distance * half;
  const back = distance * .6 + shift * .8;
  view.position.set(x + sx * back, y + distance * .8 - shift * .6, z + sz * back);
  view.lookAt(x + sx * shift * .8, y - shift * .6, z + sz * shift * .8);
}
function cancelPlace() {
  plotRequest++;
  findingPlot.value = false;
  if (placeStruct) { scene.remove(placeStruct.group); placeStruct.dispose(); }
  placeStruct = null;
  placing.value = null; roomEdit = null; placePointer = -1;
  snapped.value = false;
  if (movingFrom) { const from = movingFrom; movingFrom = null; restoreSite(from); saveGame(); shareSites(); }
}
// A downhill flight can project several metres past the cached flat model.
// Reserve only its narrow strip, not another full house-sized rectangle.
function siteBoxes(bp: BlueprintId, x: number, z: number, rot: number, half: [number, number], treads?: number): Clearing[] {
  const boxes: Clearing[] = [[x, z, rot, ...half]];
  const home = blueprintById[bp].home;
  if (home) boxes.push(stairArea(x, z, rot, treads ?? home.minSteps, home));
  return boxes;
}
const surveyField=fieldSurvey((x,z)=>heightAt(x,z),waterSurfaceAt);
function placeProblem(bp: (typeof BLUEPRINTS)[number], x: number, z: number, trialRot?: number): string {
  const trial = trialRot !== undefined, rot = trialRot ?? placeAt.rot;
  const obstacles: Solid[] = trial ? [] : blockers;
  let banks: ReturnType<typeof fitBanks> | undefined = placeStruct?.group.userData.banks;
  let ground: ReturnType<typeof homeGround> | undefined;
  if (inside.value) return "Aquí dins no s'hi pot construir.";
  if (mount) return "Baixa de la mascota per construir.";
  if (bp.furniture) {
    const home = homeAt(x,z,0,true);
    if (!home || (roomEdit && home !== roomEdit)) return "Entra a una cabana o casa teva acabada.";
    const fp = footprint(bp.id);
    const fit = fitRoom(home,blueprintById[home.bp].home!,placeAt,fp,false);
    if (!fit || Math.hypot(x-fit.x,z-fit.z) > .001) return "El moble toca la paret.";
    const room = blueprintById[home.bp].home!;
    if (entryBlocked(room.d,fit.lx,fit.lz,rot-home.rot,fp)) return "Deixa lliure la porta.";
    if (sites.some(o => blueprintById[o.bp].furniture && boxesOverlap(x,z,rot,fp,o.x,o.z,o.rot,footprint(o.bp),.016))) return "Hi ha un altre moble al mig.";
    return "";
  }
  if(bp.id==="field"){
    if(fieldDistance(draftField,player.x-x,player.z-z,rot)<.38)return "Deixa una mica més d’espai al teu voltant.";
    const why=surveyField(draftField,x,z,rot);
    if(why)return why;
  }
  if ((trial || Number.isFinite(aim.x)) && !bp.flat && !bp.bridge && !bp.overWater && !bp.inWater && !bp.attaches) {
    const [w,d]=bp.wallHalf || footprint(bp.id);
    const dx=player.x-x,dz=player.z-z,c=Math.cos(rot),s=Math.sin(rot);
    if(Math.abs(dx*c-dz*s)<w+.38 && Math.abs(dx*s+dz*c)<d+.38) return "Deixa una mica més d’espai al teu voltant.";
  }
  if (Math.abs(x) > WORLD.W / 2 - 10 || Math.abs(z) > WORLD.D / 2 - 10) return "Massa a la vora del mapa.";
  const host = bp.attaches ? (snapped.value ? hostOf(x, z, rot) : null) : undefined;
  if (host === null) return "El porxo va contra la paret d'una cabana o d'una casa teva acabada. Acosta-t'hi.";
  if (bp.overWater) {
    const far = [x - Math.sin(rot) * (bp.radius - 0.4), z - Math.cos(rot) * (bp.radius - 0.4)], near = [x + Math.sin(rot) * (bp.radius - 0.4), z + Math.cos(rot) * (bp.radius - 0.4)];
    if (waterSurfaceAt(far[0]!, far[1]!) === null) return "L'extrem de la passera ha de quedar sobre l'aigua. Posa't a la riba mirant el riu.";
    if (waterSurfaceAt(near[0]!, near[1]!) !== null) return "L'entrada de la passera ha de tocar la riba.";
  } else if (bp.inWater && waterSurfaceAt(x, z) !== null) {
    const rv = nearestRiver(x, z, 8);
    if (!rv) return "Aquesta peça va dins d'un riu, no en un llac ni en una bassa.";
    if (bp.bridge) {
      if (trial) banks = fitBanks(bp.bridge, x, z, rot, surfaceHeight);
      if (!banks || rv.halfW * 2 > banks.l - 2) return "El riu és massa ample per a aquest pont.";
      if (banks.lower < rv.y + .15) return "Els dos caps del pont han de tocar terra.";
      if (!banks.ok) return "La riba és massa dreta. Mou el pont una mica riu amunt o avall.";
    }
  } else if (bp.inWater === "must") {
    return bp.bridge ? "El pont va sobre un riu. Posa't a la riba mirant l'aigua." : "La rampa d'aigua va dins d'un riu. Posa't a la riba mirant l'aigua.";
  } else {
  if (bp.home) {
    ground = trial ? homeGround(bp.home, x, z, rot, heightAt) : placeStruct!.group.userData.ground;
    if (!ground || !supportedHome(bp.home, ground)) return "Aquí fa massa pendent.";
  } else if (bp.id !== "chute" && bp.id !== "field" && !host && siteGround(x, z, bp.radius).slope > 0.5 + bp.radius * 0.22) return "Aquí fa massa pendent.";
  if (riverDistance(x, z) < bp.radius + 1.2) return "Massa a prop de l'aigua.";
  if (bp.id === "chute") {
    // the chute is straight: the ground under it must be about straight too
    const s = Math.sin(rot), c = Math.cos(rot), half = CHUTE.l / 2;
    const a = heightAt(x + s * half, z + c * half), b = heightAt(x - s * half, z - c * half);
    if (Math.abs(a - b) > 5) return "Aquí fa massa pendent.";
    for (const k of [-0.5, 0, 0.5]) if (Math.abs(heightAt(x + s * half * k, z + c * half * k) - ((a + b) / 2 + ((a - b) / 2) * k)) > 0.3) return "El terreny fa un bony o un clot aquí: el canal no hi quedaria ben assentat.";
  }
  }
  if (PLACES.some((l) => Math.hypot(x - l.pos[0], z - l.pos[1]) < 11)) return "Massa a prop d'un edifici.";
  const entrance = trial && bp.home && ground
    ? entranceProfile(x, ground.y, z, rot, heightAt, bp.home) : placeStruct?.group.userData;
  if (bp.home && entrance?.entryGap) return "L’escala no arriba a terra. Gira el plànol.";
  const fp: [number, number] = bp.bridge && banks ? [banks.l / 2,bp.bridge.w / 2] : footprint(bp.id,placeStruct ?? undefined);
  const boxes = siteBoxes(bp.id, x, z, rot, fp, entrance?.treads);
  const stairs = boxes.slice(1);
  if (stairs.length) {
    const [cx,cz,,,hd] = stairs[0]!;
    if (waterSurfaceAt(cx + hd*Math.sin(rot), cz + hd*Math.cos(rot)) !== null) return "L’escala ha de tocar terra ferma.";
  }
  // Paths may meet a bridge, but the river cannot hold two decks at the
  // same spot. Check blueprints and unfinished sites too, before payment.
  if (bp.bridge && sites.some(o => blueprintById[o.bp].bridge &&
      boxesOverlap(x, z, rot, fp, o.x, o.z, o.rot, footprint(o.bp, o.s ?? undefined), 0.05))) {
    return "Aquí ja hi ha un pont. Mou el plànol riu amunt o avall.";
  }
  // pieces may stand side by side; held against another one, they touch
  if (!bp.flat && sites.some(o => {
    const other = blueprintById[o.bp];
    if (other.furniture || other.flat || o === host) return false;
    const occupied = siteBoxes(o.bp, o.x, o.z, o.rot, footprint(o.bp, o.s ?? undefined), o.s?.group.userData.treads);
    return boxes.some(([ax,az,a,w,d]) => occupied.some(([bx,bz,b,u,v]) =>
      boxesOverlap(ax,az,a,[w,d],bx,bz,b,[u,v],!trial && snapped.value ? -.08 : .3)));
  }) || shelters.value.some(([sx,sz]) => Math.hypot(x-sx,z-sz) < bp.radius+2.2 ||
    (stairs.length && cleared(sx,sz,stairs,2.2)))) return "Hi ha una altra obra al mig.";
  const ownSolids = new Set(sites.flatMap((o) => o.solids)), pc = Math.cos(rot), ps = Math.sin(rot);
  const cx = Math.floor(x / CELL), cz = Math.floor(z / CELL);
  let stairBlocked = false;
  // three cells around: the village landmarks are big (6 m), a closer look would miss them
  for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
    for (const solid of grid.get(`${cx + i},${cz + j}`) || []) {
      if (ownSolids.has(solid)) continue; // other pieces are checked above, as rectangles
      const [ox, oz, r] = solid;
      if (stairs.length && cleared(ox, oz, stairs, r + .25)) {
        stairBlocked = true;
        obstacles.push(solid);
      } else if (bp.overWater || r > 2) {
        if (Math.hypot(x - ox, z - oz) < r + (bp.overWater ? 1.3 : bp.radius) + (r > 2 ? 2 : 0)) return r > 2 ? "Massa a prop d'un edifici." : "Hi ha arbres o roques al mig.";
      } else {
        // a tree or a rock inside the piece's rectangle (not its circle: a long wall can run close past a trunk)
        const lx = (ox - x) * pc - (oz - z) * ps, lz = (ox - x) * ps + (oz - z) * pc;
        if (Math.abs(lx) < fp[0] + r + 0.25 && Math.abs(lz) < fp[1] + r + 0.25) obstacles.push(solid);
      }
    }
  }
  if (stairBlocked) return "Hi ha un obstacle a l’escala. Gira el plànol.";
  return obstacles.length ? "Hi ha arbres o roques al mig." : "";
}
function updatePlacing(dt = 0.016) {
  if (!placing.value || !placeStruct) return;
  if (roomEdit && homeAt(player.x,player.z,-.4,true)!==roomEdit) {
    cancelPlace();
    return;
  }
  placeAt.turn += reduced ? placeTurnGoal - placeAt.turn : (placeTurnGoal - placeAt.turn) * Math.min(1, dt * 12);
  const bp = blueprintById[placing.value];
  const d = (bp.id==="field"?fieldHalf(draftField)[1]:bp.radius) + (bp.furniture ? 0.7 : 1.4) + placeDist;
  const direct = Number.isFinite(aim.x);
  const x = direct ? aim.x : player.x + Math.sin(player.dir) * d;
  const z = direct ? aim.y : player.z + Math.cos(player.dir) * d;
  const river = riverSeat(placing.value, x, z);
  const host = bp.furniture ? roomEdit || homeAt(x,z,0,true) : null;
  Object.assign(placeAt, river || { x, z, rot: (host?.rot ?? (player.dir + Math.PI)) + placeAt.turn });
  let held = false;
  if (host) {
    const fit = fitRoom(host,blueprintById[host.bp].home!,placeAt,footprint(bp.id),snapOn.value && !fineAim);
    if(fit) { placeAt.x=fit.x; placeAt.z=fit.z; held=fit.held; }
  } else held = bp.attaches ? attachPlacing() : !river && !bp.furniture && !fineAim && snapOn.value && snapPlacing(bp);
  if (held !== snapped.value) { snapped.value = held; placeWhy.value = "?"; }
  seat(placeStruct.group, placing.value, placeAt.x, placeAt.z, placeAt.rot);
  blockers.length = 0;
  const why = placeProblem(bp, placeAt.x, placeAt.z);
  if (bp.id==="hive" || bp.id==="gardenBed") {
    linksBed.value=!!(beeLore.value && (bp.id==="hive" ? bees.bedFor(placeAt) : bees.hiveFor(placeAt)));
  }
  if(bp.id==="field" && draftField.rows.includes("sunflower")){
    linksSun.value=false;
    const plot={...placeAt,field:draftField};
    for(const hive of bees.hives) if(sunflowerAt(hive,plot)){linksSun.value=true;break;}
  } else if(bp.id==="hive")linksSun.value=!!nearestSunflower(placeAt,blooming);
  if (siteOverview.value) markBlockers();
  if (bp.furniture && host) guidePlacement(placeStruct.group, footprint(bp.id), !!why, false);
  else if (siteOverview.value && bp.bridge) guideBridge(placeStruct.group, bp.bridge, !!why);
  else if(siteOverview.value && bp.id==="field")guidePlacement(placeStruct.group,fieldHalf(draftField),!!why,false);
  else if (siteOverview.value && bp.wallHalf) guidePlacement(placeStruct.group, bp.wallHalf, !!why, true);
  if (why !== placeWhy.value) {
    placeWhy.value = why;
    showPieces(placeStruct, bp.furniture ? placeStruct.pieces.length : 0, why ? "invalid" : "valid");
  }
  if (!why && !bp.furniture) shadeOutdoorPlan(placeStruct);
}
function confirmPlace() {
  if (!placing.value || !placeStruct) return;
  placeAt.turn=placeTurnGoal;
  updatePlacing();
  if (!placing.value || !placeStruct) return;
  // The live placement line already explains the problem and updates
  // immediately. A timed copy would linger over a valid suggestion.
  if (placeWhy.value) return;
  snapped.value = false;
  plotRequest++; findingPlot.value = false;
  if (movingFrom) {
    // Keep exactly the stages paid for before the move.
    const from = movingFrom;
    movingFrom = null;
    scene.remove(placeStruct.group);
    placeStruct.dispose();
    placeStruct = null;
    placing.value = null; roomEdit = null; placePointer = -1;
    restoreSite({ ...from, x: placeAt.x, z: placeAt.z, rot: placeAt.rot });
    say("Col·locada.");
    saveGame();
    shareSites();
    return;
  }
  const st: Site = { id: Date.now().toString(36), bp: placing.value, x: placeAt.x, z: placeAt.z, rot: placeAt.rot, built: 0, s: null, solids: [], fire: null };
  if(st.bp==="field")st.field=readField(draftField);
  sites.push(st);
  addSite(st, placeStruct);
  selectWork(st);
  placeStruct = null;
  placing.value = null; roomEdit = null; placePointer = -1;
  const bp = blueprintById[st.bp];
  const dist = st.field ? fieldDistance(st.field,player.x-st.x,player.z-st.z,st.rot) :
    Math.hypot(player.x-st.x,player.z-st.z) - bp.radius;
  if (!bp.furniture && dist >= 2.2)
    say("Acosta’t a l’obra per construir.");
  else if(st.field) say(touch.value ? "Mantén premut «Sembra» per sembrar els rengles." : "Prem E per sembrar un rengle o mantén-la per sembrar tot el camp.");
  else say(touch.value ? "Mantén premut «Construeix» per muntar les peces." : "Prem E per posar una peça o mantén-la per continuar.");
  workHintTimer = noticeTimer;
  saveGame();
  shareSites();
}
function dropSite(st: Site) {
  removeKite(st);
  homes.delete(st);
  bees.remove(st);
  pens.delete(st);
  if (winding && winding.root === st.s?.group) winding = null;
  gardens.delete(st);
  blooming.delete(st);
  decks.delete(st);
  if (roofOf === st) resetRoof();
  cutaways.get(st)?.dispose();
  cutaways.delete(st);
  bridges.delete(st);
  removeSignal(st);
  if (st.lamp) siteLights.remove(st.lamp.source);
  if (st.fire) siteLights.remove(st.fire.light);
  if (st.s) { scene.remove(st.s.group); st.s.dispose(); }
  for (const o of st.solids) removeSolid(o);
  if (st.fire) shelterFires.splice(shelterFires.indexOf(st.fire), 1);
  sites.splice(sites.indexOf(st), 1);
  siteTick.value++;
  if (selectedWork === st) selectedWork = null;
  if (siteNear.value === st) siteNear.value = null;

}
function removeSite(st: Site) {
  if (st.built > 0 || st.owner) return;
  dropSite(st);
  saveGame();
  shareSites();
}

/* ---------- building with friends: everyone sees everyone's buildings and can work on them ---------- */
function siteRecord({id,bp,x,z,rot,built,ripeAt,watered,field,aqua,extinguished,pattern,kite}: Site): SiteLite {
  if (bp==="standard") return {id,bp,x,z,rot,built,pattern:flagPattern(pattern),kite:kite===true};
  if (bp==="watchFire" && extinguished===true) return {id,bp,x,z,rot,built,extinguished};
  if (bp==="lanternPost" && aqua===true) return {id,bp,x,z,rot,built,aqua};
  if(bp==="hive")return {id,bp,x,z,rot,built,ripeAt};
  if(bp==="field") return {id,bp,x,z,rot,built,ripeAt,watered,field:readField(field)};
  return bp==="gardenBed" ? {id,bp,x,z,rot,built,ripeAt,watered} : {id,bp,x,z,rot,built};
}
function ownSites(): SiteLite[] {
  const saved = sites.filter((st) => !st.owner).map(siteRecord);
  // A move is a preview until confirmed. Autosaves must keep the original.
  if (movingFrom) saved.push({ ...movingFrom });
  return saved;
}
let shareTimer = 0;
function shareSites() {
  clearTimeout(shareTimer);
  shareTimer = window.setTimeout(() => network.emit("sites", { from: network.me(), list: ownSites() }), 150);
}
network.on("joined", () => shareSites());
network.on("sites", (d) => {
  const { from, list } = d as { from: number; list: SiteLite[] };
  if (!scene || from === network.me()) return;
  const theirs = sites.filter((st) => st.owner === from);
  for (const l of list) {
    if (!blueprintById[l.bp]) continue;
    const st = theirs.find((o) => o.id === l.id);
    if (st?.bp==="standard" && l.bp===st.bp){
      st.pattern=flagPattern(l.pattern);
      st.kite=l.kite===true;
      dressStandard(st);
    }
    if (st?.bp==="watchFire" && l.bp===st.bp && !!st.extinguished !== (l.extinguished===true)) {
      st.extinguished=l.extinguished===true;
      refreshSignal(st);
    }
    if (st?.lamp && l.bp==="lanternPost" && !!st.aqua !== (l.aqua===true)) {
      st.aqua = l.aqua===true;
      lightPost(st.lamp.source, st.lamp.pane, sky.sun, st.aqua);
    }
    if(st?.bp==="hive" && l.bp==="hive" && l.ripeAt!==st.ripeAt && l.ripeAt!==undefined){
      const now=Date.now();
      st.ripeAt=ripeningTime(l.ripeAt,now);
      showHoney(st,now);
    }
    if(st?.bp==="field" && l.bp==="field"){
      const f=readField(l.field);
      if(f.width!==st.field?.width || f.rows.join()!==st.field.rows.join()){
        dropSite(st);
        const replacement:Site={...l,field:f,s:null,solids:[],fire:null,owner:from};
        sites.push(replacement);
        addSite(replacement);
        continue;
      }
    }
    if ((st?.bp==="gardenBed" || st?.bp==="field") && l.ripeAt !== undefined && (st.ripeAt!==l.ripeAt || !!st.watered!==!!l.watered)) {
      st.watered = l.watered === true;
      st.ripeAt=l.ripeAt;
      refreshCrop(st,Date.now());
    }
    if (!st) { const ns: Site = { ...l, s: null, solids: [], fire: null, owner: from }; sites.push(ns); addSite(ns); }
    else if (st.x !== l.x || st.z !== l.z || st.rot !== l.rot) {
      st.x = l.x; st.z = l.z; st.rot = l.rot; st.built = l.built;
      if (st.s) seat(st.s.group, st.bp, st.x, st.z, st.rot);
      refreshSite(st);
    } else if (st.built !== l.built) {
      if (st.s && l.built > st.built) for (let i = st.built; i < l.built; i++) if (st.s.pieces[i]) fitRemote(st.s.pieces[i]!);
      st.built = l.built;
      refreshSite(st);
    }
  }
  for (const st of theirs) if (!list.some((l) => l.id === st.id)) dropSite(st);
});
network.on("left", (id) => { for (const st of sites.filter((o) => o.owner === id)) dropSite(st); });
// a friend put a piece on one of my buildings, with their own materials
network.on("work", (d) => {
  const { owner, id, at } = d as { owner: number; id: string; at: number };
  if (owner !== network.me()) return;
  if (movingFrom?.id === id && movingFrom.built === at && placeStruct && at < placeStruct.pieces.length) {
    movingFrom.built++;
    saveGame();
    shareSites();
    return;
  }
  const st = sites.find((o) => !o.owner && o.id === id);
  if (st && st.s && st.built === at && st.built < st.s.pieces.length) {
    fitRemote(st.s.pieces[st.built]!);
    st.built++;
    refreshSite(st);
    saveGame();
  }
  shareSites();
});
// gateway doors stand shut and swing open when you, a friend or a pet comes near
function updateGates(dt: number) {
  for (const st of sites) {
    if ((st.bp !== "gateWood" && st.bp !== "gateStone") || !st.s || Math.abs(st.x - player.x) > 60 || Math.abs(st.z - player.z) > 60) continue;
    let near = Math.hypot(st.x - player.x, st.z - player.z) < 3.4;
    if (!near) for (const a of network.friends.value.values()) if (!a.away && a.state && !a.state.inside && Math.hypot(st.x - a.state.x, st.z - a.state.z) < 3.4) { near = true; break; }
    if (!near) near = fauna.some((f) => Math.hypot(st.x - f.x, st.z - f.z) < 2.6);
    for (const pc of st.s.pieces) {
      const leaf = pc.obj;
      if (!leaf.userData.leaf) continue;
      const open = (leaf.userData.open ??= leaf.rotation.y) as number, goal = near ? open : 0;
      leaf.rotation.y = reduced ? goal : leaf.rotation.y + (goal - leaf.rotation.y) * Math.min(1, dt * 5);
    }
  }
}
const bucketFull = ref(false);
const waterAction = ref<"well" | "fountain" | "river" | "garden" | null>(null);
let sunPatch: ReturnType<typeof sunflowerPatch> | undefined;
let irises: ReturnType<typeof riverIris> | undefined;
let gardenSpray: ReturnType<typeof wateringArc> | undefined;
let winding: { root: THREE.Group; progress: number } | null = null;
let riverAccess = false;
let hasGarden = false;

function irrigationAction() {
  if ((!riverAccess && !doneNear.value) || mount || !canHandlePet() || cooking.value || siteNear.value || atDoor.value ||
      race || chase || relay || hide || torch || competition.value) return null;
  const st = doneNear.value;
  if (bucketFull.value) {
    return st && gardens.has(st) && !st.watered && gardens.get(st) !== "ripe"
      ? "garden" : null;
  }
  if ((st?.bp === "well" || st?.bp === "fountain") && st.s && siteDone(st) &&
      Math.abs(st.s.group.position.y - player.y) < 1.15) return st.bp;
  if (riverAccess && hasGarden && !st && !canPick.value && !canFeed.value && !canFind.value && !canStation.value)
    return "river";
  return null;
}

function useWater() {
  const action = irrigationAction(), st = doneNear.value;
  if (!action || action !== waterAction.value) return;
  if (st && !inReach(st)) return;
  if (action === "garden") {
    if (!st?.s) return;
    const now = Date.now();
    const beds = irrigate(st, gardens.keys(), now);
    if (!beds.length) return;
    for (const bed of beds) refreshCrop(bed, now);
    if (!reduced && !calm.value) gardenSpray?.pour(player, st.s.group);
    bucketFull.value = false;
    const msg = beds.length > 1 ? "Has regat "+beds.length+" parcel·les." : st.field ? "Camp regat." : "Bancal regat.";
    say(msg + " La collita trigarà la meitat.");
    shareSites();
  } else {
    if (action === "river" && !bucketReach(player, nearestRiver(player.x,player.z,9), waterSurfaceAt, surfaceHeight)) return;
    if (action === "well" && st?.s && !reduced && !calm.value) {
      if (winding) turnWell(winding.root, 1);
      winding = {root:st.s.group,progress:0};
    }
    bucketFull.value = true;
    say("Galleda plena. Ja pots regar l’hort.");
  }
  if (st) player.dir = Math.atan2(st.x-player.x,st.z-player.z);
  crouchKey = .42;
  waterAction.value = null;
  saveGame();
}

const gardens = new Map<Site, CropStage>();
const blooming = new Set<Site>();
const linksSun=ref(false), doublesHoney=ref(false);
let sunHive: Site|null=null, sunRevision=-1;
function inBloom(st:Site, on:boolean) {
  if(blooming.has(st)===on)return;
  if(on)blooming.add(st);
  else blooming.delete(st);
  sunRevision=flightRevision=-1;
}
const nearbyCrop = ref<CropStage | null>(null);
const pickupLabel = computed(() => nearbyCrop.value && canPick.value
  ? "Recull " + PICKUP_NAME[canPick.value].slice(0, -1).toLowerCase()
  : "Recull");
let nextCropCheck = 0;
function refreshCrop(st: Site, now: number) {
  if (!st.s || !siteDone(st)) { gardens.delete(st); inBloom(st,false); return; }
  st.ripeAt = ripeningTime(st.ripeAt,now);
  const phase = cropStage(st.ripeAt,now);
  if(st.field){
    paintField(st.s.group,st.field,phase,!!st.watered && phase!=="ripe");
    batchField(st.s.group);
    inBloom(st,phase==="ripe" && st.field.rows.includes("sunflower"));
    gardens.set(st,phase);
    return;
  }
  shadeSoil(st.s.group, !!st.watered && phase!=="ripe");
  if (gardens.get(st) === phase) return;
  displayCrop(st.s.group,phase);
  gardens.set(st,phase);
}
const wildEntrance=chestnut.point(.66,2.035), wildMeadow=chestnut.point(-1.3,5.25);
let flightRevision=-1, nextFlights=0;
const routes:{home:Site,bed?:Site,bloom?:{x:number,y:number,z:number}}[]=[];
function updateBees(daylight:boolean) {
  if(!swarm || !grove || !comb)return;
  swarm.begin();
  const dx=player.x-chestnut.x,dz=player.z-chestnut.z;
  const d2=dx*dx+dz*dz;
  comb.visible=d2<60*60;
  const flying=daylight && !reduced && !calm.value;
  if (d2<30*30) {
    const y=grove.group.position.y;
    if(!beeLore.value && player.grounded && !inside.value && !editor.value && !loading.value && !ride &&
      approachComb(dx*Math.cos(chestnut.dir)-dz*Math.sin(chestnut.dir),
        dx*Math.sin(chestnut.dir)+dz*Math.cos(chestnut.dir),player.y-y)){
      beeLore.value=true;
      flightRevision=-1;
      say("Has descobert la bresca. Ara els teus ruscos pol·linitzen les maduixeres.");
      saveGame();
    }
    if(flying)swarm.flight(time,wildEntrance[0],y+3,wildEntrance[1],wildMeadow[0],y+1,wildMeadow[1],Math.min(1,(30-Math.sqrt(d2))*.2),10);
  }
  if(flying && bees.hives.size){
    if(flightRevision!==siteTick.value || time>=nextFlights){
      routes.length=0;
      for(const home of bees.hives){
        if((home.x-player.x)**2+(home.z-player.z)**2>30**2)continue;
        const target=nearestSunflower(home,blooming);
        routes.push({home,bed:beeLore.value ? bees.bedFor(home) : undefined,
          bloom:target ? {...target,y:heightAt(target.x,target.z)+1.55} : undefined});
        if(routes.length===4)break;
      }
      flightRevision=siteTick.value;
      nextFlights=time+.34;
    }
    for(const {home,bed,bloom} of routes){
      if(!home.s)continue;
      const c=Math.cos(home.rot),s=Math.sin(home.rot),y=home.s.group.position.y;
      const scale=Math.min(1,(26-Math.hypot(home.x-player.x,home.z-player.z))*.21);
      if(scale<=0)continue;
      if(bloom)swarm.flight(time+home.z+.8,home.x+.64*s,y+.54,home.z+.64*c,
        bloom.x,bloom.y,bloom.z,scale,bed ? 3 : 5);
      if(!bloom || bed)swarm.flight(time+home.z,home.x+.64*s,y+.54,home.z+.64*c,bed?.x??home.x+1.6*s-c,
        bed?.s ? bed.s.group.position.y+.49 : y+1.66,bed?.z??home.z+1.6*c+s,scale,bloom ? 2 : 5);
    }
  }
  swarm.end();
}
function showHoney(st:Site, now:number) {
  const jar=st.s?.group.getObjectByName("Honey ready");
  if(!jar)return;
  jar.visible=siteDone(st) && !!st.ripeAt && st.ripeAt<=now;
  const bonus=jar.parent?.getObjectByName("Sunflower honey");
  if(bonus)bonus.visible=jar.visible && !!nearestSunflower(st,blooming);
}
function collectHoney() {
  const st=doneNear.value, now=Date.now();
  if(!st?.s || !bees.hives.has(st) || !canHandlePet() || !inReach(st) || mount || !takeHoney(st,now,RIPEN_MS))return;
  const extra=!!nearestSunflower(st,blooming);
  pantry.honey+=extra ? 2 : 1;
  honeyReady.value=false;
  showHoney(st,now);
  crouchKey=.45;
  say(extra ? "Dos pots de mel gràcies als gira-sols." : "Un pot de mel a la motxilla.");
  saveGame();
  shareSites();
}
function updateCrops() {
  if ((gardens.size || bees.hives.size) && time >= nextCropCheck) {
    const now=Date.now();
    for (const [st,stage] of gardens) if (stage !== "ripe" && cropStage(st.ripeAt!, now) !== stage) refreshCrop(st,now);
    for(const hive of bees.hives) showHoney(hive,now);
    nextCropCheck = time+.5;
  }
  const st=doneNear.value;
  const reachable=st && !mount && canHandlePet();
  const hive=st?.bp==="hive" ? st : null;
  if(sunHive!==hive || sunRevision!==siteTick.value) {
    sunHive=hive;
    sunRevision=siteTick.value;
    doublesHoney.value=!!hive && !!nearestSunflower(hive,blooming);
  }
  honeyReady.value=!!(st && reachable && st.bp==="hive" && st.ripeAt && Date.now()>=st.ripeAt);
  nearbyCrop.value = st && reachable ? gardens.get(st) ?? null : null;
}
function inReach(st:Site){
  return st.field ? fieldDistance(st.field,player.x-st.x,player.z-st.z,st.rot)<1.6 :
    Math.hypot(st.x-player.x,st.z-player.z)<blueprintById[st.bp].radius+1.6;
}
function harvestBed(plan?:Field) {
  const st=doneNear.value, now=Date.now();
  if (!st?.s || (st.bp!=="gardenBed" && st.bp!=="field") || st.owner || !siteDone(st) || !canHandlePet() || mount ||
      !inReach(st) ||
      !st.ripeAt || st.ripeAt>now || gardens.get(st)!=="ripe") return;
  if(st.field){
    const gain=produce(st.field);
    granary.wheat+=gain.wheat;
    granary.carrot+=gain.carrot;
    granary.flax+=gain.flax;
    pantry.pips+=gain.sunflower;
    if(plan && plan.width===st.field.width && plan.rows.length===st.field.rows.length)st.field=readField(plan);
    const take=[gain.wheat && "Blat ×"+gain.wheat,gain.carrot && "Pastanagues ×"+gain.carrot,gain.flax && "Lli ×"+gain.flax,gain.sunflower && "Pipes ×"+gain.sunflower];
    say(take.filter(Boolean).join(" · ")+" · Camp sembrat.");
    siteTick.value++;
  }
  st.watered = false;
  st.ripeAt=now+RIPEN_MS;
  refreshCrop(st,now);
  nearbyCrop.value="flower";
  if(st.field){crouchKey=.45; saveGame(); shareSites();return;}
  const pollinated=extraBerry.value;
  pantry.strawberry+=YIELD+Number(pollinated);
  player.dir=Math.atan2(st.x-player.x,st.z-player.z);
  crouchKey=.45;
  for (const side of pollinated ? [-1,0,1] : [-1,1]) {
    const m=looseStrawberry();
    const x=st.x+side*.49*Math.cos(st.rot), z=st.z-side*.49*Math.sin(st.rot);
    m.position.set(x,st.s.group.position.y+.43,z);
    scene.add(m);
    pickups.push({m,kind:"strawberry",x,z,y0:m.position.y,flies:.001});
  }
  say(pollinated ? "Tres maduixes gràcies a les abelles." : "Dues maduixes a la motxilla.");
  saveGame();
  shareSites();
}
function updateBuilding(dt: number) {
  if (selectedWork && (siteDone(selectedWork) || Math.hypot(player.x-selectedAt.x,player.z-selectedAt.y)>1.5)) selectedWork = null;
  // Never reach through a wall to work on furniture. Share the player's
  // room query across the unfinished and completed item searches.
  const currentRoom = homeAt(player.x, player.z, 0);
  const candidates=workArea(player.x,player.z,siteTick.value);
  let best: Site | null = null, bd = 2.2;
  for (const st of candidates) {
    if (!st.s || st.built >= st.s.pieces.length) continue;
    const room = blueprintById[st.bp].furniture && homeAt(st.x, st.z, 0);
    if (room && room !== currentRoom) continue;
    const d = st.field ? fieldDistance(st.field,player.x-st.x,player.z-st.z,st.rot) :
      Math.hypot(st.x - player.x, st.z - player.z) - blueprintById[st.bp].radius - (room ? 12 : 0);
    if (d >= (blueprintById[st.bp].furniture ? 1.2 : 2.2)) continue;
    if (st === selectedWork) { best = st; break; }
    if (d < bd) { bd = d; best = st; }
  }
  if (siteNear.value !== best) { siteNear.value = best; workProgress.value = 0; }
  // nearest finished piece of yours, to move or undo
  let done: Site | null = null, dd = 1.6;
  if (!best && !placing.value) for (const st of candidates) {
    if (!st.s || st.owner || st.built < st.s.pieces.length) continue;
    const furniture = !!blueprintById[st.bp].furniture;
    const gap = st.field ? fieldDistance(st.field,player.x-st.x,player.z-st.z,st.rot) :
      Math.hypot(st.x - player.x, st.z - player.z) - blueprintById[st.bp].radius;
    if (furniture) {
      if (gap >= 1.2) continue;
      const room = homeAt(st.x, st.z, 0, true);
      if (room && room !== currentRoom) continue;
    }
    // inside a home the furniture comes first: the home itself is always "near"
    const d = gap - (furniture ? 100 : 0);
    if (d < dd) { dd = d; done = st; }
  }
  if (doneNear.value !== done) { doneNear.value = done; undoAsk.value = ""; }
  updateCrops();
  waterAction.value = irrigationAction();
  gardenSpray?.update(dt);
  if (winding) {
    const t = winding.progress = Math.min(1, winding.progress + dt / 1.68);
    turnWell(winding.root, t);
    if (t === 1) winding = null;
  }
  for (let i = fittingPieces.length - 1; i >= 0; i--) {
    const q = fittingPieces[i]!;
    q.phase = Math.min(1, q.phase + dt / .61);
    q.pose(q.phase);
    if (q.phase >= 1) fittingPieces.splice(i, 1);
  }
  if (sleeping.value || cooking.value || mount || surf || roll || ride || fainting || !player.grounded || placing.value || chopping.value) {
    stopWork(); return;
  }
  if (stroke && stroke.phase < CONTACT && (best !== stroke.site || best.built !== stroke.index)) {
    stopWork(); return;
  }
  if (!stroke && (working.value || queuedPiece)) {
    if (!best?.s) { stopWork(); return; }
    const piece = best.s.pieces[best.built]!;
    const have = haveOf(piece.needs).value;
    if (have < piece.qty) {
      stopWork();
      say("Et falta material. " + matText(piece.needs, piece.qty - have) + " més.");
      return;
    }
    queuedPiece = false;
    stroke = { site: best, piece, index: best.built, phase: 0,
      pose: fitPiece(piece.obj, piece.needs, best.built % 2 ? -1 : 1) };
  }
  if (!stroke) return;
  const { site, piece, phase } = stroke;
  const next = Math.min(1, phase + dt / strokeDuration(piece.needs));
  stroke.phase = next;
  if (!reduced) stroke.pose(next);
  player.dir = Math.atan2(site.x - player.x, site.z - player.z);
  workProgress.value = Math.min(1, next / CONTACT);
  if (character) {
    character.work.on = true;
    character.work.phase = phase < CONTACT && next >= CONTACT ? CONTACT : next;
  }
  if (phase < CONTACT && next >= CONTACT) {
    const have = haveOf(piece.needs);
    if (!site.s || have.value < piece.qty) { stopWork(); return; }
    stroke.pose(CONTACT);
    have.value -= piece.qty;
    if (site.owner) network.emit("work", { owner: site.owner, id: site.id, at: site.built });
    site.built++;
    refreshSite(site);
    const complete = site.built === site.s.pieces.length;
    impact(piece, complete);
    if (complete) {
      working.value = queuedPiece = false;
      say(site.field ? "Camp sembrat. Madurarà en tres minuts." : "Obra acabada. " + blueprintById[site.bp].name + ".");
      updateSafety();
    }
    saveGame();
    if (!site.owner) shareSites();
  }
  if (next >= 1) {
    stroke = null;
    workProgress.value = 0;
    if (character) character.work.on = false;
  }
}
// "de" before a consonant, "d'" before a vowel or h: "de Mescla", "d'Harmonia"
const buildList = computed(() => {
  void siteTick.value;
  const atHome = canFurnish.value;
  return BLUEPRINTS.map((b) => {
    const cost = costOf(b.id);
    const parts = (Object.keys(cost) as BuildMaterial[]).filter((m) => cost[m]).map((m) => `${matText(m, cost[m])} (en tens ${haveOf(m).value})`);
    const mats = (Object.keys(cost) as BuildMaterial[]).filter((m) => cost[m]).map((m) => ({ m, n: cost[m], short: Math.max(0, cost[m] - haveOf(m).value) }));
    return {
      ...b,
      mats,
      costText: parts.join(", "),
      what: b.id==="hive" && beeLore.value
        ? "Un pot cada tres minuts, dos si hi ha gira-sols florits a 6 m. Les maduixeres pol·linitzades donen una maduixa més."
        : b.what,
      lockTag: b.id==="oven" && !granary.oven ? "Molí de vent" : b.id==="watchFire" && signals.value!==3 ? "Carbonera" : b.id==="icebox" && !icePlan.value ? "Pou de neu" : b.id==="boardwalk" && !sawBest.value ? "Serradora" : b.furniture && !atHome ? "Només a casa teva" : "",
      locked: b.id==="oven" && !granary.oven
        ? "Busca les garbes de blat amb cintes vermelles al costat de la porta d’un molí de vent d’Edició."
        : b.id==="watchFire" && signals.value!==3
        ? "Agafa una torxa al costat de la barraca de la carbonera i encén els dos focs de guaita del camí."
        : b.id==="icebox" && !icePlan.value
        ? "Acciona el torn del pou de neu. Segueix el camí de la fageda fins al trineu carregat de gel."
        : b.id==="boardwalk" && !sawBest.value
        ? "Fes tres talls a la serradora del riu. Busca el banderí de color mel al costat de la roda."
        : b.furniture && !atHome ? "Entra a una cabana o casa teva acabada per posar-hi mobles." : "",
    };
  });
});
const choosingFlag=ref(false);
const flagSite=computed(()=>{
  void siteTick.value;
  const st=doneNear.value;
  return st?.bp==="standard" && st.owner===undefined && !placing.value && siteDone(st) ? {st,pattern:st.pattern||"",kite:!!st.kite} : null;
});
watch(()=>flagSite.value?.st,()=>{choosingFlag.value=false;});
function decorateFlag(pattern:string, kite:boolean){
  const st=flagSite.value?.st;
  if(!st || !sites.includes(st) || !inReach(st) || !wardrobe.value.some(o=>o.zone===pattern))return;
  if(kite && !visited.value.has(windPattern))return;
  const launch=kite && !st.kite;
  st.pattern=pattern;
  st.kite=kite;
  dressStandard(st,launch);
  triggerRef(doneNear);
  saveGame();
  shareSites();
}
const canTint = computed(() => {
  void siteTick.value;
  const st = doneNear.value;
  return !!(flightBest.value && st?.lamp && st.owner===undefined && siteDone(st) && !placing.value);
});
function changePane() {
  const st = doneNear.value;
  if (!canTint.value || !st?.lamp || !sites.includes(st) || !inReach(st)) return;
  st.aqua = !st.aqua;
  lightPost(st.lamp.source, st.lamp.pane, sky.sun, st.aqua);
  // Site objects are raw, so also refresh the text on the button.
  triggerRef(doneNear);
  saveGame();
  shareSites();
}
const buildLine = computed(() => {
  if (flagSite.value && choosingFlag.value) return flagSite.value.pattern ? fabric(flagSite.value.pattern).label : "Ratlles";

  if (signalPrompt.value==="need")return signals.value ? "Pots recuperar la flama al foc encès." : "Agafa una torxa al foc de la barraca.";
  if (signalPrompt.value==="rain")return "La pluja apaga les torxes.";
  if (signalPrompt.value==="light" || signalPrompt.value==="take" || signalPrompt.value==="relight")
    return "Focs de guaita · "+(signals.value ? 1 : 0)+"/2";
  if (millNear.value && !placing.value) return "Molí de vent · Forn de pa desbloquejat";
  if (canOven.value && !placing.value) {
    if (baking.value) return "Treu el pa a la franja daurada per guanyar-ne un més.";
    return "Forn de pa · Blat "+Math.min(granary.wheat,2)+"/2";
  }
  if (canLift.value && !placing.value)
    return icePlan.value ? "Pou de neu · Gelera desbloquejada" : "Treu neu per aprendre a construir una gelera.";
  if (canMix.value && !placing.value)
    return "Gelera · Maduixes "+Math.min(pantry.strawberry,2)+"/2 · Mel "+Math.min(pantry.honey,1)+"/1";
  if (canSaw.value && !placing.value)
    return sawBest.value ? "Serradora · Rècord "+sawBest.value+" / 300" : "Tres talls per aprendre a fer un camí de taulons.";
  if (canFlight.value && !placing.value)
    return flightBest.value ? "Millor volta · "+flightTime(flightBest.value) : "Passa pels quatre eixams en 45 s per guanyar el vidre turquesa.";
  if (canTint.value) return doneNear.value?.aqua ? "Fanal · Vidre turquesa" : "Fanal · Vidre ambre";
  void siteTick.value;
  if(placing.value==="field" && draftField.rows.includes("sunflower"))
    return placeWhy.value || (linksSun.value ? "A l’abast del rusc · 2 pots de mel quan floreixin" : "Acosta el rengle de gira-sols a 6 m del rusc per doblar la mel.");
  if(placing.value==="hive" && linksSun.value)return placeWhy.value || "Gira-sols a l’abast · 2 pots de mel";
  if ((placing.value==="hive" || placing.value==="gardenBed") && beeLore.value) {
    return placeWhy.value || (linksBed.value ? "A l’abast de les abelles · 3 maduixes per collita" : "Acosta el rusc i el bancal a 6 m per tenir una maduixa més.");
  }
  if (placing.value && movingFrom) return placeWhy.value || "Arrossega la peça. Cancel·la per tornar-la al lloc inicial.";
  if(placing.value==="field")return placeWhy.value || (draftField.width+" × "+draftField.rows.length+" m · "+(movingFrom?"Mou el camp":matText("branch",rowCost(draftField.width)*draftField.rows.length)));
  if(doneNear.value && blooming.has(doneNear.value) && nearbyCrop.value==="ripe" && !placing.value){
    for(const h of bees.hives)if(sunflowerAt(h,doneNear.value))return "Mentre els gira-sols siguin al camp, el rusc donarà el doble de mel.";
  }
  if(doneNear.value?.field && nearbyCrop.value && !placing.value)return nearbyCrop.value==="ripe"?"Camp a punt de collir":doneNear.value.watered?"Camp regat":"Camp en creixement";
  if (placing.value) return placeWhy.value || (touch.value ? "Toca el terra o arrossega la peça." : "Fes clic a terra o arrossega la peça.");
  if (doneNear.value?.bp==="hive" && doublesHoney.value) return honeyReady.value ? "Mel de gira-sol a punt" : "Gira-sols en flor · Les abelles preparen dos pots";
  if (doneNear.value?.bp==="hive") return honeyReady.value ? "Mel a punt" :
    beeLore.value && bees.bedFor(doneNear.value) ? "Les abelles pol·linitzen el bancal" : "Rusc · Les abelles preparen la mel";
  if (nearbyCrop.value==="ripe" && extraBerry.value) return "Bancal pol·linitzat · 3 maduixes";
  if (nearbyCrop.value==="flower") return "Maduixeres en flor";
  if (nearbyCrop.value==="green") return "Maduixes verdes";
  const st = siteNear.value;
  if (!st || !st.s) return "";
  const p = st.s.pieces[st.built];
  if (!p) return "";
  const have = haveOf(p.needs).value;
  if(st.field) return `Rengle ${st.built + 1} de ${st.s.pieces.length} · ${matText(p.needs,p.qty)}${have<p.qty ? " · En tens "+have : ""}`;
  return `${blueprintById[st.bp].name} · ${visibleBuilt(st)} de ${st.s.pieces.length} ${st.s.pieces.length===1 ? "peça" : "peces"}. Ara ${p.qty === 1 ? "cal" : "calen"} ${matText(p.needs, p.qty)}${have < p.qty ? ` i en tens ${have}` : ""}.`;
});

/* ---------- goats: flocks on the open meadows; walk up to them and they step away, so you can drive them
   into a pen of yours. Each one that goes in pays in branches. They never run from you and nothing hurts them. */
const FLOCKS: [number, number][] = [[150, 380], [860, 120], [-560, 640], [-820, -200], [380, -700]];
const GOATS_EACH = 5;
function spawnGoats() {
  FLOCKS.forEach(([fx, fz], k) => {
    // the nearest open, dry, fairly level spot to where the flock is meant to be
    let hx = fx, hz = fz, best = Infinity;
    for (let ring = 0; ring < 9 && best > 1; ring++) for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2, x = fx + Math.cos(a) * ring * 14, z = fz + Math.sin(a) * ring * 14;
      const slope = Math.abs(heightAt(x + 5, z) - heightAt(x - 5, z)) + Math.abs(heightAt(x, z + 5) - heightAt(x, z - 5));
      const cost = slope + (woodedAt(x, z) ? 6 : 0) + (waterSurfaceAt(x, z) !== null || riverDistance(x, z) < 14 ? 30 : 0) + (pathDistance(x, z) < 6 ? 4 : 0) + ring * 0.2;
      if (cost < best) { best = cost; hx = x; hz = z; }
    }
    for (let i = 0; i < GOATS_EACH; i++) {
      const a = buildAnimal("goat", true), ang = (i / GOATS_EACH) * Math.PI * 2;
      const x = hx + Math.cos(ang) * 4, z = hz + Math.sin(ang) * 4;
      a.group.position.set(x, heightAt(x, z), z);
      scene.add(a.group);
      fauna.push({ a, x, z, obj: [x, z], house: [hx, hz], radius: 9, fleeing: false, angle: 0, flock: k });
    }
  });
}
// a goat that is inside a finished pen of yours stays there
function goatInPen(f: Beast) {
  const st = nearbyPen(f.x,f.z,PEN_R-.9);
  if (!st) return;
  putInPen(f, st);
  const n = fauna.filter((o) => o.flock !== undefined && o.pen === st.id).length;
  if (!f.paid) { f.paid = true; branches.value += 3; }
  if(n>=3 && journal.herd<3) {logs.value+=2; say("Ramat a recer! Has guanyat dos troncs.");}
  journal.herd=Math.max(journal.herd,n);
  if(n!==3) say(`Una cabra ha entrat al tancat. N'hi ha ${n}. +3 branques.`);
  saveGame();
}
function spawnFauna() {
  for (const [speciesKey, n0] of POPULATION) {
    const n = speciesKey === "newt" ? n0 : Math.round(n0 * 3); // the land is four times bigger: three times the animals keeps them easy to come across
    for (let i = 0; i < n; i++) {
      const a = buildAnimal(speciesKey, true);
      let x: number, z: number, radius = 45;
      if (speciesKey === "newt") {
        const shelf=newtHome(i);
        if (!shelf) continue;
        [x,z]=shelf;
        radius=.93;
      } else if (speciesKey === "squirrel") {
        const [tx, tz] = world.trees[Math.floor(Math.random() * world.trees.length)]!;
        x = tx + 1; z = tz; radius = 6;
        if(i===0) { [x,z]=chestnut.point(1.7,5.04); radius=2.16; }
      } else {
        // somewhere dry (a few tries), never born in a river
        const dry = (px: number, pz: number) => waterSurfaceAt(px, pz) === null;
        let tries = 0;
        do {
          x = (Math.random() - 0.5) * (WORLD.W - 80); z = (Math.random() - 0.5) * (WORLD.D - 80);
          if (heightAt(x, z) > 80) { x *= 0.5; z *= 0.5; }
        } while (!dry(x, z) && ++tries < 30);
      }
      a.group.position.set(x, heightAt(x, z), z);
      scene.add(a.group);
      const angle=Math.random()*Math.PI*2;
      const fly=a.flies ? flightPath(x,z,angle,surfaceHeight,i===0) : undefined;
      fauna.push({ a, x, z, obj: [x, z], house: [x, z], radius, fleeing: false, angle, fly });
    }
  }
  spawnGoats();
}

let chase:{target:Beast;x:number;z:number;start:number;next:number}|undefined;
const chaseNear=ref(false),canRelay=ref(false);
function atSaw() {
  return Math.abs(player.x-sawBench.x)<2.5 && Math.abs(player.z-sawBench.z)<3.6 &&
    bySawBench(player.x,player.y,player.z,surfaceHeight(sawBench.x,sawBench.z));
}
function startSaw() {
  if (!canSaw.value || dialogOpen.value || !atSaw() || placing.value || siteNear.value || !player.grounded) return;
  sawOpen.value=true;
}
function finishSaw(score:number) {
  if (!sawOpen.value || !sawRecord(score)) return;
  if (score>sawBest.value) {
    sawBest.value=score;
    saveGame();
  }
  void bellSound();
}
// The two trail baskets can be lit in either order. The player remembers
// each one, even if the torch goes out or they leave and return later.
type Plume = ReturnType<typeof signalPlume>;
const villageSignals = new Map<Site, Plume>();
const campSignals: {x:number;y:number;z:number;flame:Plume}[] = [];
function setUpSignals(land:Wonders) {
  const materials=buildMaterials();
  for(const [x,z] of signalPosts) {
    const y=surfaceHeight(x,z);
    const stand=new THREE.Group(), {base,basket}=watchFire(materials);
    const flame=signalPlume(land.puff);
    siteLights.add(flame.light);
    stand.name="Foc de guaita";
    stand.position.set(x,y,z);
    stand.rotation.y=Math.atan2(.8,.6);
    stand.add(base,basket,flame.mesh);
    flame.mesh.visible=false;
    land.group.add(stand);
    campSignals.push({x,y,z,flame});
  }
}
function removeSignal(st:Site) {
  const fire=villageSignals.get(st);
  if (!fire) return;
  siteLights.remove(fire.light);
  fire.dispose();
  villageSignals.delete(st);
}
function refreshSignal(st:Site) {
  const lit=villageSignals.get(st);
  if(st.bp!=="watchFire" || !st.s || !siteDone(st) || !wonders) {
    removeSignal(st);
    return;
  }
  const fire=lit ?? signalPlume(wonders.puff);
  fire.mesh.visible=st.extinguished!==true;
  if (!lit) {
    siteLights.add(fire.light);
    st.s.group.add(fire.mesh);
    villageSignals.set(st,fire);
  }
}
function tickSignals(t:number,night:number) {
  for(let i=0;i<campSignals.length;i++) {
    const {flame}=campSignals[i]!;
    flame.mesh.visible=!!(signals.value & (1<<i));
    if(flame.mesh.visible)flame.update(t,night);
  }
  for(const fire of villageSignals.values())if(fire.mesh.visible)fire.update(t,night);
}
const coalFire={x:camp.hearth[0],y:camp.y,z:camp.hearth[1]};
function signalAction() {
  const st=doneNear.value;
  if(st?.bp==="watchFire" && !st.owner && villageSignals.has(st) && st.s && inReach(st) &&
     Math.abs(st.s.group.position.y-player.y)<1.17 && !homeAt(player.x,player.z,0))
    return st.extinguished ? "on" : "off";
  if(Math.abs(player.x-camp.x)>31 || Math.abs(player.z-camp.z)>25)return "";
  const wet=weather && (weather.rain>.5 || weather.storm);
  if (signals.value!==3 && !torch && bySignal(player,coalFire))return wet ? "rain" : "take";
  for(let i=0;i<campSignals.length;i++) {
    if(!bySignal(player,campSignals[i]!))continue;
    if(signals.value===3)return "plan";
    if(wet)return "rain";
    if(signals.value & (1<<i))return torch ? "" : "relight";
    return torch ? "light" : "need";
  }
  return "";
}
const signalLabels={
  take:"Agafa una torxa",relight:"Torna a encendre la torxa",light:"Encén el foc de guaita",
  plan:"Veure el plànol del foc de guaita",on:"Encén el foc de guaita",off:"Apaga el foc de guaita",
  need:"",rain:"","":""
};
function useSignal() {
  const action=signalAction();
  if(!action || action!==signalPrompt.value || !canHandlePet() || mount || dialogOpen.value || !player.grounded)return;
  if(action==="plan")return showPlan("watchFire");
  if(action==="on" || action==="off") {
    const st=doneNear.value!;
    st.extinguished=action==="off";
    refreshSignal(st);
    shareSites();
    triggerRef(doneNear);
  } else if(action==="take" || action==="relight") {
    lightTorch("camp");
  } else if(action==="light") {
    const index=campSignals.findIndex(post=>bySignal(player,post));
    if(index<0 || !torch)return;
    signals.value|=1<<index;
    tickSignals(time,sky.night);
    if(signals.value===3) {
      if(torch.borrowed)dropTorch("");
      say("Ja pots construir un foc de guaita al poblat.");
      void bellSound();
    } else say("Un foc encès de dos.");
  } else return;
  signalPrompt.value=signalAction();
  saveGame();
}

function viewOven() {
  if (millNear.value && granary.oven) showPlan("oven");
}
function atOven(st:Site|null): st is Site {
  return !!st && st.bp==="oven" && !st.owner && siteDone(st) && inReach(st) &&
    Math.abs(player.y-st.s!.group.position.y)<1.12 && !homeAt(player.x,player.z,0);
}
function useOven() {
  const st=doneNear.value;
  if (!canOven.value || dialogOpen.value || !canHandlePet() || mount || !atOven(st) || granary.wheat<2) return;
  if (batch) {
    if (batch.site===st && baking.value>=goldenFrom) finishBread(baking.value);
    return;
  }
  player.goal=null;
  batch={site:st, animate:ovenAnimation(st.s!.group)};
  baking.value=.001;
  batch.animate(baking.value);
}
function finishBread(t:number) {
  batch?.animate(0);
  batch=null;
  baking.value=0;
  const count=collectBread(granary,pantry,t);
  if (!count) return;
  say(count===3 ? "Al punt! Tres pans de pagès a la motxilla." : "Dos pans de pagès a la motxilla.");
  saveGame();
}
function updateOven(dt:number) {
  if (!batch || dialogOpen.value) return;
  if (!canOven.value || batch.site!==doneNear.value || !canHandlePet() || mount ||
      !atOven(batch.site) || granary.wheat<2) { finishBread(0); return; }
  baking.value=Math.min(1,baking.value+dt/bakingSeconds);
  if (baking.value===1) finishBread(1);
  else batch.animate(baking.value);
}
function atIcebox(st:Site|null) {
  return !!st && st.bp==="icebox" && !st.owner && siteDone(st) && inReach(st) &&
    Math.abs(player.y-st.s!.group.position.y)<1.12 && !homeAt(player.x,player.z,0);
}
function useWinch() {
  if (!canLift.value || lifting.value || dialogOpen.value || !canHandlePet() || mount ||
      !snowWell.atWinch(player.x,player.y,player.z)) return;
  if (icePlan.value) { showPlan("icebox"); return; }
  lifting.value=.001;
  player.goal=null;
}
function mixSorbet() {
  if (!canMix.value || churning || dialogOpen.value || !canHandlePet() || mount ||
      !atIcebox(doneNear.value) || !canChurn(pantry)) return;
  churning=doneNear.value;
  player.goal=null;
  mixing.value=.001;
}
function updateIce(dt:number) {
  if (dialogOpen.value) return;
  if (lifting.value) {
    const near=canLift.value && canHandlePet() && !mount && snowWell.atWinch(player.x,player.y,player.z);
    lifting.value=near ? Math.min(1,lifting.value+dt/liftSeconds) : 0;
    if (lifting.value===1) {
      icePlan.value=true;
      lifting.value=0;
      say("Ja pots construir la gelera. La trobaràs a Construeix.");
      saveGame();
    }
    wonders?.well.lift(lifting.value,icePlan.value);
  }
  if (!churning) return;
  const lid=churning.s?.group.getObjectByName("Icebox lid");
  const valid=canMix.value && churning===doneNear.value && canHandlePet() && !mount &&
    atIcebox(churning) && canChurn(pantry);
  const t=valid ? Math.min(1,mixing.value+dt/1.65) : 0;
  if (lid) lid.rotation.x=-1.24*THREE.MathUtils.smoothstep(t,0,.24)*(1-THREE.MathUtils.smoothstep(t,.75,1));
  mixing.value=t;
  if (t>0 && t<1) return;
  churning=null;
  mixing.value=0;
  if (t===1 && churn(pantry)) {
    say("Sorbet de maduixa a la motxilla.");
    saveGame();
  }
}
function seeBoardwalk() {
  if (!sawBest.value) return;
  sawOpen.value=false;
  showPlan("boardwalk");
}
function showPlan(id:"oven"|"boardwalk"|"icebox"|"watchFire") {
  buildOpen.value=true;
  pickTab("works");
  buildPick.value=id;
  void nextTick(()=>document.querySelector<HTMLElement>(".game__plan-card[aria-pressed=true]")?.scrollIntoView({block:"nearest"}));
}
type TorchRelay = {kind:"torch"; stations:ReturnType<typeof lightRoute>;model:ReturnType<typeof lights>;seen:Set<number>;start:number};
type Flight = {kind:"flight"; target:number; start:number};
let relay:TorchRelay|Flight|undefined;
let flightArt:ReturnType<typeof glowTrail>|undefined;
let circuit:ReturnType<typeof glowCircuit>=[];
let pathRevision=-1;
const canFlight=ref(false);
const meadow=WONDERS.clearing;
function startFlight(){
  if(!canFlight.value || relay || race || chase || hide || competition.value || !player.grounded ||
    !circuit[0] || !inSwarm(player,circuit[0]) || sky.night<.3 || pathRevision!==siteTick.value)return;
  canFlight.value=false;
  canRelay.value=false;
  relay={kind:"flight",target:1,start:time};
}
function updateFlight(){
  const run=relay?.kind==="flight"?relay:undefined;
  const d2=(player.x-meadow.x)**2+(player.z-meadow.z)**2;
  if(inside.value || d2>130**2 || sky.night<.16 || editor.value || loading.value){
    if(flightArt)flightArt.points.visible=false;
    if(run)leaveTrial();
    canFlight.value=false;
    return;
  }
  if(!flightArt){
    flightArt=glowTrail(surfaceHeight);
    scene.add(flightArt.points);
  }
  if(!run && pathRevision!==siteTick.value){
    pathRevision=siteTick.value;
    circuit=glowCircuit(meadow,(x,z)=>{
      if(waterSurfaceAt(x,z)!==null || sites.some(st=>(st.x-x)**2+(st.z-z)**2<(blueprintById[st.bp].radius+1.4)**2))return null;
      const [u,v]=staticCollision(x,z,0);
      return (x-u)**2+(z-v)**2<.01 ? surfaceHeight(x,z) : null;
    });
  }
  const first=circuit[0];
  if(!first){canFlight.value=false;flightArt.points.visible=false;return;}
  canFlight.value=!relay && !race && !hide && !chase && !competition.value && !placing.value && !siteNear.value &&
    !sleeping.value && !cooking.value && !mount && !ride && !fainting && !surf && !roll && !fishing &&
    player.grounded && sky.night>=.3 && inSwarm(player,first);
  if(run){
    const elapsed=time-run.start;
    const target=nextSwarm(circuit,run.target,elapsed,player);
    if(target<0 || ride || mount || surf || fainting || sleeping.value || placing.value){
      leaveTrial();
      if(target<0)say("S’ha acabat el temps. Torna a l’eixam central per repetir.");
    } else {
      if(target!==run.target)void bellSound();
      if(target===circuit.length){
        const ms=Math.max(1,Math.round(elapsed*1000));
        const firstWin=!flightBest.value, won=firstWin || ms<flightBest.value;
        if(won)flightBest.value=ms;
        leaveTrial();
        if(won)saveGame();
        say(flightTime(ms)+" · "+(firstWin ? "Ja pots posar vidre turquesa als teus fanals." :
          won ? "Nou rècord de la clariana!" : "Millor volta "+flightTime(flightBest.value)));
      }else{
        run.target=target;
        courseStatus.value="Cuques de llum · "+(target-1)+"/4 · "+Math.ceil(FLIGHT_SECONDS-elapsed)+" s";
      }
    }
  }
  const i=relay?.kind==="flight"?relay.target:0;
  const fade=Math.min(1,(130-Math.sqrt(d2))/28,(sky.night-.16)*5);
  flightArt.show(circuit[Math.max(0,i-1)]!,circuit[i]!,time,fade,reduced || calm.value);
}
function leaveTrial(){
  competition.value=undefined;roundLabel.value="";
  if(chase)chase.target.fleeing=false;
  chase=undefined;
  if(relay?.kind==="torch")relay.model.dispose();
  relay=undefined;courseStatus.value="";
}
function runChase(){
  if(chase || relay || competition.value || mount || inside.value)return;
  const target=fauna.find(f=>f.a.species==="squirrel" && !f.pet && !f.feeding && Math.hypot(f.x-player.x,f.z-player.z)<11);
  if(!target)return;
  chase={target,x:target.x,z:target.z,start:time,next:time+1};
  chaseNear.value=false;
  // A loose chestnut, not an item removed from the backpack.
  say("L’esquirol s’endú una castanya. Talla-li el pas!");
}
function startRelay(){
  if(relay || chase || competition.value || !torch || sky.night<.3)return;
  const stations=lightRoute(player.x,player.z,(x,z)=>{
    const y=surfaceHeight(x,z);
    if(waterSurfaceAt(x,z)!==null || Math.abs(y-player.y)>6 || Math.abs(x)>WORLD.W/2-5 || Math.abs(z)>WORLD.D/2-5 ||
       Math.hypot(surfaceHeight(x+1,z)-y,surfaceHeight(x,z+1)-y)>.6 ||
       sites.some(st=>Math.hypot(st.x-x,st.z-z)<blueprintById[st.bp].radius+1))return null;
    const [u,v]=resolveCollision(x,z);
    return Math.hypot(x-u,z-v)>.05?null:y;
  });
  if(!stations.length){say("Busca un terreny més obert per encendre els fanals.");return;}
  const model=lights(stations,buildMaterials().wood);
  scene.add(model.root);relay={kind:"torch",stations,model,seen:new Set(),start:time};
}
const benefit=shallowRef<Site|null>(null);
const restingSeat=shallowRef<Site|null>(null);
function villageAction(){
  const item=benefit.value;
  if(!item || !sites.includes(item) || !siteDone(item) || item.owner || Math.hypot(item.x-player.x,item.z-player.z)>3)return;
  if(item.bp==="woodshed"){
    const times=journal.issues.length-journal.restored;
    if(times<=0)return;
    journal.restored=journal.issues.length;branches.value+=4*times;
    say("Has recollit "+4*times+" branques seques del llenyer.");benefit.value=null;
  }else if(item.bp==="table"){
    backpackOpen.value=true;
  }else{
    releaseKeys();player.goal=null;
    restingSeat.value=restingSeat.value===item?null:item;
  }
  saveGame();
}
function tickTrials(){
  tickCup(performance.now());
  updateFlight();
  if(relay?.kind==="torch"){
    if(!torch || sky.night<.15 || time-relay.start>90){leaveTrial();say("S’ha apagat la flama del camí.");return;}
    const r=relay;
    for(const [i,p] of r.stations.entries()){
      if(!r.seen.has(i) && Math.hypot(p.x-player.x,p.z-player.z,p.y-player.y)<2.7){
        r.model.light(i);r.seen.add(i);void bellSound();
      }
    }
    courseStatus.value="Fanals · "+r.seen.size+"/3 · "+Math.ceil(90-time+r.start)+" s";
    if(r.seen.size===3){
      journal.flames++;logs.value+=2;leaveTrial();saveGame();say("El camí torna a fer llum. +2 troncs.");
    }
  }
  if(chase){
    const t=time-chase.start,d=Math.hypot(chase.target.x-player.x,chase.target.z-player.z);
    courseStatus.value="L’esquirol · "+Math.ceil(35-t)+" s";
    if(t>35 || inside.value || mount){leaveTrial();say("Ha amagat la castanya.");}
    else if(t>1.3 && d<2.1 && Math.abs(footing.height(chase.target)-player.y)<2) {
      journal.squirrel++;pantry.chestnut+=2;leaveTrial();saveGame();say("L’has atrapat! Dues castanyes a la motxilla.");
    }
  }
}
const canLure=ref(false),canBake=ref(false);
let lureUntil=0;
function lureHerd(){
  if(!canLure.value || !canHandlePet() || !granary.carrot)return;
  granary.carrot--;
  lureUntil=time+26;
  canLure.value=false;
  say("Les cabres et segueixen. Porta-les al tancat.");
  saveGame();
}
function bake(){
  if(granary.wheat<2 || cooking.value || !fireNearby() || !canBake.value)return;
  granary.wheat-=2;
  pantry.bread++;
  crouchKey=.55;
  say("Pa de pagès a la motxilla.");
  saveGame();
}
function weaveLinen(){
  const st=doneNear.value;
  if(st?.bp!=="loom" || st.owner || !siteDone(st) || !inReach(st) || granary.flax<3 || granary.linen)return;
  granary.linen=true;
  granary.flax-=3;
  wearScarf(linen.id,true);
  say("Ja portes la bufanda de lli de ribera.");
  saveGame();
}
function moveFauna(dt: number) {
  const route = trail.value;
  if (route && (route.pet !== companion.value || mount || inside.value || roll || ride || surf || placing.value ||
      feedAnim || fainting || sleeping.value || fishing || time >= route.until || route.target.picked ||
      route.target.flies || !route.target.m.parent || Math.hypot(route.target.x-player.x,route.target.z-player.z)>32)) stopTrail();
  const guide = trail.value;
  for (const f of fauna) {
    const resting = f.pet && !f.pen && f !== companion.value && f !== mount;
    const dPlayer = resting || f === mount ? 0 : Math.hypot(f.x - player.x, f.z - player.z);
    const visible = !resting && (f === mount || dPlayer < (f.a.aquatic ? 22 : 120));
    const model = f.a.group;
    // Three still walks invisible skeletons when updating world transforms.
    if (visible && !model.parent) scene.add(model);
    else if (!visible && model.parent) model.removeFromParent();
    model.visible = visible;
    if (resting || (f.a.aquatic && !visible)) continue;
    if (f.fly) {
      f.fly(dt, model);
      f.x=model.position.x;
      f.z=model.position.z;
      if (visible) f.a.animate(time, true, false);
      continue;
    }
    if (f === mount) continue; // your movement moves it
    if (f.feeding) continue; // it is eating what you gave it
    const aside = !inside.value && !f.pen && f.contact && f.contact.until>time && f.contact.spot;
    if (chase?.target===f) {
      if(time>=chase.next || Math.hypot(f.x-f.obj[0],f.z-f.obj[1])<.6 || !f.fleeing){
        const a=Math.atan2(f.z-player.z,f.x-player.x)+Math.sin(time*2.6)*.75;
        const x=f.x+Math.cos(a)*7,z=f.z+Math.sin(a)*7;
        f.obj=Math.hypot(x-chase.x,z-chase.z)>17 ? [chase.x,chase.z] : [x,z];
        chase.next=time+1.5;
      }
      f.fleeing=true;
    } else if (aside) {
      if (guide?.pet === f) stopTrail();
      f.obj=aside;
      f.fleeing=false;
    } else if (guide?.pet === f) {
      followTrail(f,guide,dt);
    } else if (f.pet && !f.pen) {
      // the pet follows you and stops one step away
      const behind: [number, number] = [player.x - Math.sin(player.dir) * 2.2 + Math.cos(player.dir) * 1.2, player.z - Math.cos(player.dir) * 2.2 - Math.sin(player.dir) * 1.2];
      if (inside.value) f.obj = [f.x, f.z];
      else if (dPlayer > 40) { f.x = behind[0]; f.z = behind[1]; f.obj = behind; }
      else if (dPlayer > 2.6) f.obj = behind;
      f.fleeing = dPlayer > 9; // if it falls behind, it runs
    } else if (f.exitPen) {
      const exit = f.exitPen;
      if (time >= exit.start) {
        if (Math.hypot(exit.gate[0]-f.x,exit.gate[1]-f.z)<.25) exit.passed = true;
        f.obj = exit.passed ? f.house : exit.gate;
        if (Math.hypot(f.obj[0]-f.x,f.obj[1]-f.z)<.2 || time>exit.start+14) f.exitPen = undefined;
      }
    } else if (f.flock !== undefined && !f.pen) {
      if (time<lureUntil && dPlayer<12 && !inside.value && !fainting){
        const scale=1.65/Math.max(1.65,dPlayer);
        f.obj=[player.x+(f.x-player.x)*scale,player.z+(f.z-player.z)*scale];
        f.house=[...f.obj]; f.radius=4;
        f.fleeing=dPlayer>3;
      } else if (dPlayer < 7 && dPlayer > 0.01 && !inside.value && !fainting) {
        const away = 7.5 - dPlayer;
        f.obj = [f.x + ((f.x - player.x) / dPlayer) * away, f.z + ((f.z - player.z) / dPlayer) * away];
        f.house = [f.obj[0], f.obj[1]]; f.radius = 5;
        f.fleeing = true; // their brisk walk, not a run
      } else if (Math.hypot(f.obj[0] - f.x, f.obj[1] - f.z) < 0.4) {
        f.fleeing = false;
        if (Math.random() < dt * 0.3) { const ang = Math.random() * Math.PI * 2, r = Math.random() * f.radius; f.obj = [f.house[0] + Math.cos(ang) * r, f.house[1] + Math.sin(ang) * r]; }
      }
      if (pens.size) goatInPen(f);
    } else {
    // they never flee from you: the game is kind to animals
    const stop = (MOUTH[f.a.species] ?? .5) + 1.25;
    if (!f.pen && !f.a.flies && dPlayer < 14 && !inside.value && (LIKES[f.a.species] || []).some((m) => pantry[m] > 0)) {
      // Leave space between the muzzle and the player for the offering.
      const k = dPlayer > stop ? stop / dPlayer : 1;
      f.obj = [player.x + (f.x - player.x) * k, player.z + (f.z - player.z) * k];
      f.fleeing = false;
    } else if (Math.hypot(f.obj[0] - f.x, f.obj[1] - f.z) < 0.4) {
      f.fleeing = false;
      if (Math.random() < dt * 0.4) {
        const ang = Math.random() * Math.PI * 2, r = Math.random() * f.radius;
        f.obj = [f.house[0] + Math.cos(ang) * r, f.house[1] + Math.sin(ang) * r];
      }
    }
    }
    const dx = f.obj[0] - f.x, dz = f.obj[1] - f.z, d = Math.hypot(dx, dz);
    const tracking = guide?.pet === f && !aside;
    const moving = d > (tracking || f.exitPen ? .1 : .4);
    if (moving) {
      const pace = chase?.target===f ? 3.9 : aside ? Math.max(f.a.speed,2.55) :
        tracking ? (f.fleeing ? 3.85 : 1.65) : f.fleeing ? f.a.fleeSpeed : f.a.speed;
      const v = Math.min(d, pace * dt);
      const nx = f.x + (dx / d) * v, nz = f.z + (dz / d) * v;
      if ((tracking && trailGround(nx,nz) === null) || !footing.step(f, nx, nz, f.a.aquatic)) {
        if (tracking) stopTrail();
        f.exitPen = undefined;
        f.obj = [f.x, f.z];
      }
      f.a.group.rotation.y = Math.atan2(dx, dz);
    }
    if (dPlayer < 3 && !inside.value && !f.a.aquatic) {
      const space = animalSpace(f.a.species, model.rotation.y, player.x-f.x, player.z-f.z,
        player.y-footing.height(f), mount ? .93 : BODY_RADIUS, player.x-f.x, player.z-f.z);
      if (space) {
        footing.step(f, player.x-space[0], player.z-space[1], false);
        f.obj = [f.x, f.z];
      }
    }
    if (!visible) continue;
    const y = footing.height(f);
    if (f.a.aquatic) {
      const yaw = f.a.group.rotation.y, dx = Math.sin(yaw)*.036, dz = Math.cos(yaw)*.036;
      // The belly follows the submerged rock, never a fixed height above it.
      const tilt = Math.atan2(surfaceHeight(f.x-dx,f.z-dz)-surfaceHeight(f.x+dx,f.z+dz), .072);
      const bank = Math.atan2(surfaceHeight(f.x+dz,f.z-dx)-surfaceHeight(f.x-dz,f.z+dx), .072);
      f.a.group.rotation.set(tilt,yaw,bank,"YXZ");
    }
    f.a.group.position.set(f.x, y, f.z);
    f.a.animate(time, moving, f.fleeing, Math.abs(f.x - player.x) < 45 && Math.abs(f.z - player.z) < 45);
  }
}

const SAFE_PLACE = 13;
// the villages (one per knowledge zone): the circle around all its places, with a margin
const VILLAGES = ZONES.map((zn) => {
  const ps = PLACES.filter((p) => p.zone === zn.slug);
  const [cx, cz] = zn.centre;
  const r = Math.max(20, ...ps.map((p) => Math.hypot(p.pos[0] - cx, p.pos[1] - cz))) + 14;
  return { x: cx, z: cz, r };
});
const villageAt = (x: number, z: number) => VILLAGES.find((v) => Math.hypot(x - v.x, z - v.z) < v.r) || null;
const SAFE_SHELTER = 2.6;
function safePlace(x: number, z: number): { kind: "destination"; place: Place } | { kind: "shelter" } | null {
  if (inside.value) return { kind: "destination", place: inside.value };
  for (const l of PLACES) {
    const st = placeState.value[l.id];
    if ((st === "open" || st === "complete") && Math.hypot(x - l.pos[0], z - l.pos[1]) < SAFE_PLACE) return { kind: "destination", place: l };
  }
  if (shelterInReach(x,z,SAFE_SHELTER)) return { kind: "shelter" };
  if (homeAt(x, z, -0.2)) return { kind: "shelter" };
  if (atShelter(x,z) || camp.indoors(x,z) || chestnut.inside(x,z)) return { kind: "shelter" };
  return null;
}

let lastSafe = "";
function updateSafety() {
  const s = safePlace(player.x, player.z);
  const key = s ? (s.kind === "destination" ? s.place.id : "shelter") : "";
  if (key === lastSafe) return;
  lastSafe = key;
  safeOpen.value = false; // each new place starts folded
  if (!s) { safe.value = null; return; }
  if (s.kind === "destination") safe.value = { heading: s.place.name, sub: catLabel(s.place.zone), place: s.place };
  else safe.value = { heading: "Al refugi", sub: "Aquí pots dormir.", place: null };
}

function leave() {
  if (inside.value) { leaveHouse(); return; }
  // pushes you a few steps out of the safe place
  const a = player.dir;
  player.goal = [player.x + Math.sin(a) * 8, player.z + Math.cos(a) * 8]; goalCheck.best = Infinity; goalCheck.t = time;
  safe.value = null;
}

/* ---------- actions ---------- */
function learn(id: string) {
  setCompleted(id, true);
  say("Apuntat com a après.");
  void bellSound();
}
// (reviewing used to give knowledge back; with the knowledge bar gone there is nothing to give)
const lastReview = ref<Record<string, number>>({});
function cull() {
  if (!canPick.value) return;
  const c = nearestPickup;
  if (!c || c.flies || c.picked) return;
  const k = c.kind;
  if (c.grove !== undefined) gatheredWeek[c.grove] = groveWeek();
  const count = tracked(k) ? 2 : 1;
  if (k === "branch") branches.value += count;
  else if (k === "stone") stones.value += count;
  else if (k === "trunk") logs.value += count;
  else pantry[k] += count;
  const berry = isFruitBush(k) && harvestBush(c.m);
  if (berry) {
    c.picked = true;
    scene.add(berry);
    pickups.push({ kind: k, m: berry, x: berry.position.x, z: berry.position.z, y0: berry.position.y, flies: .001 });
  } else {
    c.flies = .001;
    c.y0 = c.m.position.y;
  }
  crouchKey = 0.45;
  player.dir = Math.atan2(c.x - player.x, c.z - player.z);
  say(count === 2 ? `×2 · ${PICKUP_NAME[k]} · ${animalLabel(companion.value!)}.` : PICKUP_NAME[k]);
  saveGame();
}
function goTo() {
  const l = placeById[destination.value];
  if (l) { player.goal = [l.pos[0], l.pos[1]]; goalCheck.best = Infinity; goalCheck.t = time; }
  destination.value = "";
}

/* ---------- sound ---------- */
let soundModule: typeof import("~/lib/game/sound") | null = null;
async function toggleSound() {
  sound.value = !sound.value;
  soundModule ||= await import("~/lib/game/sound");
  if (sound.value) { await soundModule.startSound(); soundModule.mute(false); soundModule.setLayers(valleySound.value); }
  else soundModule.mute(true);
}
async function bellSound() {
  if (!sound.value || !soundModule) return;
  await soundModule.bell();
  soundModule.setLayers(valleySound.value);
}

/* ---------- editor ---------- */
function openEditor() {
  menuOpen.value=false;
  releaseKeys();
  previewTurn = -.21;
  editor.value = true;
}
function closeEditor() {
  previewDrag=undefined;
  saveLook();
  editor.value = false;
}

// One optional story for the whole valley. Weekly texts never become a backlog of missions.
const valley = reactive(readValley());
let farm: ReturnType<typeof makeFarmstead> | undefined;
const nearFarm = ref(false);
const storyOpen = ref(false);
const played = computed(() => !!(journal.squirrel || journal.flames || journal.herd>=3 || journal.spin) ||
  valley.caughtFish || skipBest.value>0 || diveBest.value>0 || Object.keys(raceBest.value).length>0);
const life = computed(() => {
  void siteTick.value;
  return villageLife(sites.filter(site => !site.owner && siteDone(site)).map(site => site.bp), played.value);
});
const stage=computed(()=>chapter(valley.repaired,visited.value.size,found.value.size,played.value,life.value.gathering));
const strides=computed(()=>[
  ["Salts amb muntura",raceBest.value.mounted ? clock(raceBest.value.mounted) : "Cabirol o senglar"],
  ["Baixada de bola",journal.pinball+" punts"],
  ["Gir de surf",journal.spin+" aterratges"],
  ["Salt al gorg",diveBest.value+" punts"],
  ["Pedres",skipBest.value+" saltirons"],
  ["L’esquirol",journal.squirrel+" captures"],
  ["Camí de nit",journal.flames+" rutes"],
  ["Pastor",Math.min(journal.herd,3)+" / 3 cabres"],
  ["Pesca · 3 min",journal.angling+" captures"],
  ["Espècies",journal.specimens.length+" / "+catches.length],
  ...catches.filter(kind=>journal.specimens.includes(kind)).map(kind=>[kind,journal.longest[kind]?journal.longest[kind]+" cm":"Capturat"]),
]);
let mast:ReturnType<typeof streamers>|undefined, homePennants:ReturnType<typeof streamers>|undefined;
function markIssue(){
  mast?.dispose();mast=undefined;
  const item=finds?.all.find(f=>f.id===newThisWeek.value?.id && !found.value.has(f.id));
  if(!item || !scene)return;
  mast=streamers(buildMaterials().wood,3,true);
  mast.root.position.set(item.x+.7,surfaceHeight(item.x+.7,item.z),item.z);
  scene.add(mast.root);
}
function dressVillage(){
  homePennants?.dispose();homePennants=undefined;
  const count=journal.issues.length+(stage.value===4?2:0);
  if(!scene || !count)return;
  const home=sites.find(s=>!s.owner && siteDone(s) && villageLife([s.bp],true).gathering);
  if(!home)return;
  homePennants=streamers(buildMaterials().wood,count,false);
  const x=home.x+Math.cos(home.rot)*(blueprintById[home.bp].wallHalf?.[0]??1.8)+Math.sin(home.rot)*1.5;
  const z=home.z-Math.sin(home.rot)*(blueprintById[home.bp].wallHalf?.[0]??1.8)+Math.cos(home.rot)*1.5;
  homePennants.root.position.set(x,surfaceHeight(x,z),z);
  scene.add(homePennants.root);
}
watch([stage,siteTick,loading,()=>journal.issues.length],()=>{if(!loading.value)dressVillage();},{flush:"post"});
watch(newThisWeek,markIssue);
const showLetter = computed(() => nearFarm.value && !valley.tucked && !loading.value && !storyOpen.value &&
  !placing.value && !racing.value && !fishView.value && !safeOpen.value && !sleeping.value && !surfing.value && !guide.value);
const valleySound = computed(() => ({
  ...zonePlaying.value,
  fonaments: valley.repaired || !!zonePlaying.value.fonaments,
  "llenguatge-musical": valley.festival || !!zonePlaying.value["llenguatge-musical"],
}));
watch(stage, (step) => {
  if (step!==4 || valley.festival) return;
  valley.festival = true;
  saveGame();
  say("Festa a la vall! Hi ha banderins a la masia i una nova capa de so.");
});
function talkToBruna() {
  if (loading.value || editor.value || placing.value || choosingStation.value || ride || racing.value ||
      sleeping.value || surfing.value || fishing || fainting || hide || mapOpen.value || buildOpen.value ||
      friendsOpen.value || backpackOpen.value || collectionOpen.value || helpOpen.value) return;
  menuOpen.value = safeOpen.value = false;
  releaseMouse(); releaseKeys();
  player.goal = null;
  storyOpen.value = true;
}
function deferStory() {
  valley.tucked = true;
  storyOpen.value = false;
  saveGame();
  say("Pots tornar a parlar amb la Bruna des del menú.");
}
function ringBell() {
  farm?.strike(time);
  void bellSound();
}
function repairBell() {
  valley.repaired = true;
  valley.tucked = false;
  saveGame();
  farm?.strike(time);
  if (sound.value) soundModule?.previewBell(false);
}
function previewDelay() {
  if (sound.value) soundModule?.previewBell(true);
}
function placeLantern(spot: Lantern) {
  const plan = lightLantern(valley, spot);
  if (!plan) return;
  const kit = costOf(plan);
  branches.value += kit.branch; stones.value += kit.stone; logs.value += kit.log;
  buildPick.value = plan;
  storyOpen.value = false;
  ringBell();
  saveGame();
  say(`La Bruna ha encès el fanal. Ja tens el material per construir: ${blueprintById[plan].name}.`);
}
function villageBuild() {
  storyOpen.value = false;
  buildTab.value = "works";
  buildPick.value = valley.lantern === "trail" ? "shelter" : "campfire";
  buildOpen.value = true;
}
let entered = false;
watch([loading, editor, index, storyOpen], () => {
  if (loading.value || editor.value || storyOpen.value) return;
  if (!entered) {
    entered = true;
    if (route.query.missio === "FT-01" && bellArticle.value) { talkToBruna(); return; }
  }
  const fresh = newThisWeek.value;
  if (fresh && !found.value.has(fresh.id) && valley.lastIssue !== fresh.id) {
    valley.lastIssue = fresh.id;
    saveGame();
    if(noticesOn.value)say(`Nova descoberta · ${fresh.title}`);
  }
});

/* ---------- input ---------- */
let down: { id: number; x: number; y: number } | null = null;
let dragging = false;
const fingers = new Map<number, { x: number; y: number }>(); // on the landscape: one turns the camera, two zoom
function onPointerDown(e: PointerEvent) {
  if(editor.value) {
    if(created.value && e.isPrimary) {
      previewDrag={id:e.pointerId,x:e.clientX};
      canvasEl.value?.setPointerCapture(e.pointerId);
    }
    return;
  }
  if (placing.value && e.isPrimary && e.button === 0 && !e.shiftKey) {
    placePointer=e.pointerId;
    canvasEl.value?.setPointerCapture(e.pointerId);
    grip.set(0,0);
    outdoorGrip = undefined;
    if (placeStruct) {
      aimAtPointer(e);
      const group = placeStruct.group;
      group.updateWorldMatrix(true, true);
      const contact = aimRay.intersectObject(group, true).find(({object}) => {
        for (let o: THREE.Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
        return true;
      });
      if (contact) {
        if (roomEdit) holdFurniture(e,placeAt.x,placeAt.z);
        else outdoorGrip = grabStructure(placeAt, aimRay.ray.direction, contact.distance);
        return;
      }
    }
    aimAtFloor(e);
    return;
  }
  if (e.pointerType === "touch") {
    canvasEl.value?.setPointerCapture(e.pointerId);
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    return;
  }
  if (e.button === 2) { lightOn = true; return; }
  if (e.button !== 0 || !e.isPrimary) return;
  canvasEl.value?.setPointerCapture(e.pointerId);
  down = { id: e.pointerId, x: e.clientX, y: e.clientY }; dragging = false;
}
function onPointerMove(e: PointerEvent) {
  if(editor.value) {
    if(previewDrag?.id===e.pointerId) {
      previewTurn+=(e.clientX-previewDrag.x)*.014;
      previewDrag.x=e.clientX;
    }
    return;
  }
  if (placing.value && e.pointerId===placePointer) {
    if(e.buttons & 1) aimAtFloor(e); else placePointer=-1;
    return;
  }
  const finger = fingers.get(e.pointerId);
  if (finger) {
    const dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    if (fingers.size === 1) {
      if (dx || dy) takeCamera();
      azimuth -= dx * 0.007;
      tilt = Math.min(1.2, Math.max(-0.9, tilt + dy * 0.005));
    } else {
      const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)![1];
      const before = Math.hypot(finger.x - other.x, finger.y - other.y), after = Math.hypot(e.clientX - other.x, e.clientY - other.y);
      if (before > 10 && after > 10 && after !== before) {
        manualZoom.value = true;
        takeCamera(false);
        camDistance = Math.min(60, Math.max(2.5, camDistance * (before / after)));
      }
    }
    finger.x = e.clientX; finger.y = e.clientY;
    return;
  }
  if (!down || e.pointerId !== down.id) return;
  if (!(e.buttons & 1)) { releaseMouse(); return; }
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  if (!dragging && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
  dragging = true;
  takeCamera();
  down.x = e.clientX; down.y = e.clientY;
  // CSS pixels are independent of device pixel ratio and OS mouse units.
  azimuth -= THREE.MathUtils.clamp(dx, -64, 64) * .0035;
  tilt = THREE.MathUtils.clamp(tilt + THREE.MathUtils.clamp(dy, -64, 64) * .0025, -.9, 1.2);
}
function releaseMouse() {
  const id = down?.id;
  down = null;
  if (id !== undefined && canvasEl.value?.hasPointerCapture(id)) canvasEl.value.releasePointerCapture(id);
}
function onPointerUp(e: PointerEvent) {
  if(e.pointerId === placePointer) { placePointer=-1; return; }
  if(previewDrag?.id===e.pointerId) {previewDrag=undefined;return;}
  if (e.pointerType === "touch") { fingers.delete(e.pointerId); return; }
  if (e.button === 2) { lightOn = false; return; }
  if (down?.id === e.pointerId) releaseMouse();
}
function onWheel(e: WheelEvent) {
  if (editor.value) return;
  e.preventDefault();
  if (placing.value) {
    // the wheel turns what you are placing (Shift: one degree at a time); with Alt it pushes it away or pulls it in
    if (blueprintById[placing.value].bridge) slideBridge(Math.sign(e.deltaY || e.deltaX) * (e.shiftKey ? .05 : .25));
    else if (e.altKey && !roomEdit) pushPlacing(-Math.sign(e.deltaY) * 0.5);
    else placeTurnGoal += Math.sign(e.deltaY || e.deltaX) * (e.shiftKey ? Math.PI / 180 : Math.PI / 12);
    return;
  }
  if (!e.deltaY) return;
  manualZoom.value = true;
  takeCamera(false);
  camDistance = Math.min(60, Math.max(2.5, camDistance - e.deltaY * 0.02)); // up zooms in, down zooms out
}
// focus (like ZL in Zelda: hold Q or the left trigger): you keep facing ahead, so
// back steps backwards and left/right side-step, instead of turning round
let focusHeld = false, focusFace = 0, focusSwing = 0;
let rollHinted = false;
function focusOn(on: boolean) {
  if (on === focusHeld) return;
  focusHeld = on;
  if (on) {
    focusFace = player.dir;
    focusSwing = 0.35; // the camera swings round behind you
  }
}
const focusing = () => focusHeld && !surf && !roll && !mount && !inside.value;
const canClimb = ref(false);
let climbHeld = false;
function holdClimb(e: PointerEvent) {
  (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  climbHeld = true;
}
function releaseKeys() {
  runToggle.value = runActive.value = false;
  stepVelocity.x = stepVelocity.z = 0;
  travelSpeed = WALK_SPEED;
  cancelSkip();
  chargeHeld=false; placePointer=-1; releaseMouse(); climbHeld = false; jump.clear(); jumpRequested = false; focusOn(false); stopRoll(); keys.clear(); fingers.clear(); stickUp(); fishHold = false; lightOn = false; lampOn.value = false; chopping.value = false; stopWork(); }
// Side panels and full-screen dialogs own input, including a key held
// before opening them. The small location tab can stay open while walking.
const dialogOpen = computed(() => sawOpen.value || chatOpen.value || mapOpen.value || friendsOpen.value || buildOpen.value ||
  backpackOpen.value || collectionOpen.value || helpOpen.value || menuOpen.value);
watch(dialogOpen, open => {
  if (open) { releaseKeys(); player.goal = null; }
}, { flush: "sync" });

function dialogKey(k: string) {
  const close = k === "escape";
  if (buildOpen.value) {
    if (choosingFurniture.value) {
      if (close) choosingFurniture.value = false;
      else if (k === "b") buildOpen.value = false;
      return;
    }
    if(k==="e" && buildTab.value==="field")planner.value?.confirm();
    else if (k === "e" && buildChosen.value && !buildChosen.value.locked) startPlacing(buildChosen.value.id);
    else if (close || k === "b") buildOpen.value = false;
  } else if (friendsOpen.value) {
    if (close) friendsOpen.value = false;
  } else if (backpackOpen.value) {
    if (close) backpackOpen.value = false;
    else if (k === "u") toggleAnimals();
    else if (k === "i") toggleBackpack();
  } else if (collectionOpen.value) {
    if (close || k === "l") collectionOpen.value = false;
  } else if (helpOpen.value) {
    if (close || k === "h") helpOpen.value = false;
  } else if (mapOpen.value) {
    if (close || k === "m") mapOpen.value = false;
  } else if (close) menuOpen.value = false;
}
function onKey(e: KeyboardEvent) {
  if (loading.value) return;
  const tag = (e.target as HTMLElement)?.tagName;
  if (storyOpen.value) return;
  if (editor.value) {
    if(created.value && tag!=="INPUT" && e.type==="keydown" && ["ArrowRight","ArrowLeft"].includes(e.key)) {
      previewTurn+=e.key==="ArrowRight"?.26:-.26;
      e.preventDefault();
    }
    if (created.value && e.key === "Escape" && e.type === "keydown") closeEditor();
    return;
  }
  const k = e.key.toLowerCase();
  if (sawOpen.value) {
    if (k==="escape" || k==="e" || k==="arrowleft" || k==="arrowright") {
      e.preventDefault();
      if (e.type==="keydown" && !e.repeat) workshop.value?.control(k);
    }
    return;
  }
  const editing = tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA";
  if (chatOpen.value) { if (k==="escape") chatOpen.value=false; return; }
  if (k==="enter" && e.type==="keydown" && !e.repeat && !editing && tag!=="BUTTON" && !dialogOpen.value && network.state.value==="inside") {
    e.preventDefault(); chatOpen.value=true; return;
  }
  if (dialogOpen.value) {
    if (e.type === "keydown" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey &&
        (!editing || k === "escape")) dialogKey(k);
    return;
  }
  if (editing) return;
  if (e.type === "keydown" && k === "j" && !e.repeat && !e.metaKey && !e.ctrlKey && !e.altKey) { talkToBruna(); return; }
  if (e.type === "keyup" && k === "c") chargeHeld = false;
  if (e.type === "keydown" && choosingStation.value) {
    const n = stationChoices.value.length;
    if (k === "arrowdown" || k === "s") stationPick.value = (stationPick.value + 1) % n;
    else if (k === "arrowup" || k === "w") stationPick.value = (stationPick.value + n - 1) % n;
    else if ((k === "enter" || k === "e" || k === " ") && !e.repeat) pickStation(stationChoices.value[stationPick.value]!);
    else if (k === "escape") choosingStation.value = false;
    else if (/^[1-9]$/.test(k) && Number(k) <= n) pickStation(stationChoices.value[Number(k) - 1]!);
    e.preventDefault();
    return;
  }
  if (e.type === "keydown" && (ride || sleeping.value || fainting)) return;
  if (e.type === "keydown") {
    if (player.goal && k !== "shift") player.goal = null; // any key stops walking on your own
    if (e.metaKey && k !== "meta") return; // with Cmd held, macOS never sends the key's release
    if (k === "meta") keys.clear();
    if (fishing && ["e","r","t","x","v","c","y"].includes(k)) return;
    // C while moving: curl into a ball (C again to get up); C standing still: crouch while you hold it
    if (k === "c" && !e.repeat) {
      if (roll) stopRoll();
      else if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].some((m) => keys.has(m))) startRoll();
      else { chargeHeld = true; startCharge(); }
    }
    if (placing.value && ["arrowup","arrowdown","arrowleft","arrowright"].includes(k)) {
      const a = roomEdit?.rot ?? azimuth;
      const dx=Number(k==="arrowright")-Number(k==="arrowleft"), dz=Number(k==="arrowdown")-Number(k==="arrowup");
      const step=e.shiftKey ? .025:.12;
      fineAim=true;
      const nx=placeAt.x+step*(dx*Math.cos(a)+dz*Math.sin(a));
      const nz=placeAt.z+step*(dz*Math.cos(a)-dx*Math.sin(a));
      if(roomEdit || Math.hypot(nx-player.x,nz-player.z)<=blueprintById[placing.value].radius+8) aim.set(nx,nz);
      updatePlacing(); e.preventDefault(); return;
    }
    if (placing.value && !roomEdit && ["w","a","s","d"].includes(k)) { aim.set(NaN,NaN); fineAim=false; }
    if (["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", "shift", "c", "y"].includes(k)) { keys.add(k); e.preventDefault(); if (k !== "shift") player.goal = null; }
    if (k === " " || e.code === "Space") {
      if (!e.repeat) jumpRequested = true;
      e.preventDefault();
    }
    if (placing.value && k === "r") { if (!e.repeat) turnPlacing(); e.preventDefault(); return; }
    if (k === "n" && !e.repeat && placing.value) toggleSnap();
    if (k === "g") lightOn = true;
    if (k === "t" && !e.repeat) { if (canSkip.value) skipStart(); else if (skipCount.value===null) throwStone(); }
    if (k === "x" && !e.repeat) lightTorch();
    if (k === "p" && !e.repeat) fishKey(true);
    if (k === "e" && !e.repeat) {
      if (placing.value) {
        // Match the visible primary action. A suggestion still needs a
        // second deliberate press before anything goes into the save.
        if (canSuggestPlace.value) suggestPlace();
        else if (!findingPlot.value) confirmPlace();
      }
      else if (siteNear.value) beginWork();
      else if (atDoor.value) useDoor();
      else if (signalLabels[signalPrompt.value]) useSignal(); else if (millNear.value) viewOven(); else if (canOven.value) useOven(); else if (canLift.value) useWinch(); else if (canMix.value) mixSorbet(); else if (canSaw.value) startSaw(); else if (canFlight.value) startFlight();
      else if (nearbyCrop.value==="ripe") harvestBed();
      else if (honeyReady.value) collectHoney(); else if (waterAction.value) useWater();
      else if (canFeed.value) feedAnimal();
      else if (nearestPickup) cull();
      else if (canFind.value) takeFind();
      else if (canStation.value) waitForTrain();
      else if (canRace.value) armRace(canRace.value);
      else if (canCook.value) cook();
      else if (canSleep.value) sleep();
      else if (nearestTree) chopping.value = true;
    }
    if (k === "q" && !e.repeat) focusOn(true);
    if (k === "r" && !e.repeat) mountOrDismount();
    if (k === "v" && !e.repeat) { if (surf) stopSurf(); else if (canSurf.value) startSurf(); }
    if (k === "i" && !e.repeat) toggleBackpack();
    if (k === "u" && !e.repeat && !e.ctrlKey && !e.metaKey) toggleAnimals();
    if (k === "l" && !e.repeat) collectionOpen.value = !collectionOpen.value;
    if (k === "k" && !e.repeat && canPen.value) usePen();
    if (k === "b" && !e.repeat) { if (placing.value) cancelPlace(); else buildOpen.value = !buildOpen.value; }
    if (k === "m" && !e.repeat) mapOpen.value = !mapOpen.value;
    if (k === "h" && !e.repeat) helpOpen.value = !helpOpen.value;
    if (k === "o" && !e.repeat && safe.value) safeOpen.value = !safeOpen.value;

    if (k === "f" && !e.repeat) eat();
    if (k === "z" && !e.repeat && canSleep.value) sleep();
    if (k === "escape") {
      releaseMouse();
      if (placing.value) cancelPlace();
      else safeOpen.value = false;
    }
  } else {
    keys.delete(k);
    if (k === "g") lightOn = false;
    if (k === "p") fishKey(false);
    if (k === "t") skipRelease();
    if (k === "e") { chopping.value = false; working.value = false; }
    if (k === "q") focusOn(false);
  }
}

/* ---------- loop ---------- */
let nearestKey: string | null = null;
let refillX = Infinity, refillZ = Infinity;
let camDist = camDistance;
const travelEye = new THREE.Vector3();
let planCamera = false;
let rockFirstPerson = false;
const rockOrbit = new THREE.Vector3();
const woods = new ForestCamera();
let canopyDistance = camDistance;
const forestFace = new THREE.Vector3(), highEye = new THREE.Vector3(), lowEye = new THREE.Vector3();
function takeCamera(allowClearance = true) {
  if (touch.value) touchView.manual(performance.now());
  // A temporary collision correction is never a new zoom preference.
  woods.steer(player, allowClearance);
}
function canopyInView(dx = 0, dz = 0, moving = false) {
  const px = player.x + dx, pz = player.z + dz;
  const py = dx || dz ? surfaceHeight(px,pz) : player.y;
  const sx = Math.sin(azimuth), sz = Math.cos(azimuth);
  const reach = Math.min(UNDER_BRANCHES, canopyDistance);
  const lensHeight = mount ? 1.67 : 1.5;
  const faceHeight = mount && character ? character.group.position.y - player.y + .53 : 1.18;
  forestFace.set(px, py + faceHeight, pz);
  highEye.set(px + sx*canopyDistance, py + lensHeight + tilt*canopyDistance, pz + sz*canopyDistance);
  // The travelling camera rises over the terrain on foot too. Looking
  // from inside a slope misses the branches above the chosen sightline.
  const lift = Math.max(0, heightAt(highEye.x, highEye.z) + 1.2 - highEye.y);
  highEye.y += lift;
  const pivot = {x:px,y:py,z:pz};
  // Score the same terrain-constrained boom that is actually rendered.
  const constrain = (eye:THREE.Vector3, distance:number, pitch:number) => {
    clearTerrain(eye,pivot,surfaceHeight,Math.hypot(distance,pitch*distance+1.6)+2);
  };
  if (!mount) constrain(highEye,canopyDistance,tilt);
  const midX = (px + highEye.x)*.5, midZ = (pz + highEye.z)*.5;
  const radius = canopyDistance*.5 + 8;
  let high = 0, limit = Infinity;
  function sample(distance: number, yaw=0) {
    const vx=yaw ? Math.sin(azimuth+yaw) : sx, vz=yaw ? Math.cos(azimuth+yaw) : sz;
    const x = px + vx*distance, z = pz + vz*distance;
    lowEye.set(x, mount ? Math.max(py + SADDLE_LENS, heightAt(x,z) + 1)
      : Math.max(py + lensHeight + .06*distance, heightAt(x,z) + 1.2), z);
    if (!mount) constrain(lowEye,distance,.06);
    let low = 0;
    treeIndex?.near(midX, midZ, radius, i => {
      const tree = worldTrees[i]!;
      if ((tree.x-midX)**2 + (tree.z-midZ)**2 > radius*radius || missingTrees.has(tree.key)) return;
      const model = systemOf(tree);
      if (!model) return;
      const leaves = model.t.leavesMesh.geometry, transform = model.items[tree.i]!;
      if (yaw) {
        const ox=tree.x-px, oz=tree.z-pz;
        const depth=ox*vx+oz*vz;
        if (depth>.55 && depth<distance+.45 && Math.abs(ox*vz-oz*vx)<.77) low=Infinity;
      } else if (distance === reach) {
        high += crownCover(leaves, transform, model.base, forestFace, highEye);
        limit = Math.min(limit, trunkLimit(tree.x-px,tree.z-pz,sx,sz,!!mount));
      }
      low += crownCover(leaves, transform, model.base, forestFace, lowEye);
    });
    return low;
  }
  const low = sample(reach);
  if (mount) return riderView(canopyView(high, low, reach, sample), limit);
  const straight = slopeView(high, low, lift, reach, sample);
  // A turn is a last resort. Don't follow an isolated twig while running.
  const view = moving && high<3 ? straight : shoulderView(straight,high,low,woods.offset,sample,!moving);
  if (view.yaw) return view;
  if (limit < reach) {
    view.score = Math.max(view.score, moving ? 8 : 12);
    view.reach = Math.min(view.reach, limit);
  }
  return view;
}
// entering houses
let house: ReturnType<typeof buildInterior> | null = null;
let hearth: Fire | null = null;
let lightRoom: ReturnType<typeof dressRoom> | undefined;
const shelterFires: Fire[] = [];
const inside = shallowRef<Place | null>(null);
const canEnter = shallowRef<Place | null>(null);
const doorOf = (l: Place): [number, number] => [l.pos[0], l.pos[1] + (l.zone === "fonaments" ? MASIA.frontZ : PLACE_SIZE[l.zone]!.front) + 1.3];
let lastHouse: Place | null = null;

/* ---------- train stations between the zones (a joke) ----------
   A train almost never comes. At Riells, one a day, and the time is a surprise. */
// the zone where the surprise train runs (on the real map, the studio's village)
const SURPRISE_TRAIN_ZONE = "gravacio";
type Station = Line & { name: string; g: THREE.Group };
let trainModel: THREE.Group | null = null;
const stations: Station[] = [];
const canStation = shallowRef<Station | null>(null);
const waitingForTrain = ref(false);
const trainStopped = ref(false); // the train is at the platform and you can board it
let train: { g: THREE.Group; e: Station; t: number; arrive: number; boarded: boolean } | null = null;
let waitUntil = 0;
function sign(text: string) {
  const c = document.createElement("canvas");
  c.width = 512; c.height = 96;
  const x = c.getContext("2d")!;
  x.fillStyle = "#f3f1ea"; x.fillRect(0, 0, 512, 96);
  x.fillStyle = "#1d2a3a"; x.fillRect(0, 0, 512, 8); x.fillRect(0, 88, 512, 8);
  x.fillStyle = "#1d2a3a"; x.font = "600 40px system-ui, sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  let size = 40;
  while (x.measureText(text).width > 480 && size > 20) { size -= 2; x.font = `600 ${size}px system-ui, sans-serif`; }
  x.fillText(text, 256, 50);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let fixedSolids: { x: number; z: number; r: number }[] = [];
function buildStations() {
  const before = new Set(world.solids);
  const outer = ["Est","Sud","Oest","Nord"];
  for (const line of lines) {
    const {x,z,dir,zone} = line;
    const name=zone.startsWith("outer-") ? outer[Number(zone.slice(6))]! : catLabel(zone);
    const {group:g,solids}=stationModel(line);
    g.position.set(x,heightAt(x,z),z);
    g.rotation.y=dir;
    world.solids.push(...solids);
    const signMat = new THREE.MeshBasicMaterial({ map: sign(name) });
    for (const side of [1,-1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(3.2,.6),signMat);
      plate.position.set(-2.27+side*.01,2.7,0);
      plate.rotation.y=side*Math.PI/2;
      g.add(plate);
    }
    scene.add(g);
    stations.push({ ...line,name,g });
  }
  indexSolids();
  // articles: laid out clear of trees, rocks, walls and rails (never of the player's own works, so they stay put)
  for (const o of world.solids) if (!before.has(o)) fixedSolids.push({ x: o[0], z: o[1], r: o[2] });
  void import("~/lib/game/finds").then((m) => { createFinds = m.createFinds; placeArticles(); });
}
// a small regional train: three smooth cars. Each car is its side profile (rounded corners; the end cars with a
// sloping nose) extruded across its width with rounded edges, cream with a green band, big windows, sliding doors
// STOP: where the first car stops along the platform, so the middle car's door is just past the canopy
const TRAIN = { W: 2.8, H: 3.2, L: 13, GAP: 13.6, BASE: 0.95, DOOR_Z: 3, STOP: 4.6 };
function trainStripes() {
  const c = document.createElement("canvas"); c.width = 4; c.height = 256;
  const x = c.getContext("2d")!;
  const band = (from: number, to: number, col: string) => { x.fillStyle = col; x.fillRect(0, 256 - to * 80, 4, (to - from) * 80); };
  band(0, 3.2, "#e3dfd5"); band(0, 0.55, "#2f5f4e"); band(0.55, 0.62, "#c9a24a"); band(1.02, 1.12, "#2f5f4e"); band(3.02, 3.2, "#d9d6cf");
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.LinearFilter;
  return t;
}
function carProfile(nose: boolean) {
  const { L, H } = TRAIN, r = 0.42, z0 = -L / 2, z1 = L / 2, s = new THREE.Shape();
  s.moveTo(z0 + r, 0);
  if (nose) {
    s.lineTo(z1 - 0.3, 0);
    s.quadraticCurveTo(z1 + 0.85, 0, z1 + 0.95, 0.85);
    s.quadraticCurveTo(z1 + 0.9, H - 1.05, z1 - 0.7, H - 0.08);
    s.quadraticCurveTo(z1 - 1.0, H, z1 - 1.4, H);
  } else {
    s.lineTo(z1 - r, 0); s.quadraticCurveTo(z1, 0, z1, r);
    s.lineTo(z1, H - r); s.quadraticCurveTo(z1, H, z1 - r, H);
  }
  s.lineTo(z0 + r, H); s.quadraticCurveTo(z0, H, z0, H - r);
  s.lineTo(z0, r); s.quadraticCurveTo(z0, 0, z0 + r, 0);
  return s;
}
function roundedRect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  return new THREE.ShapeGeometry(s, 10);
}
function buildTrain(): THREE.Group {
  const { W, H, L, GAP, BASE, DOOR_Z } = TRAIN, bev = 0.28;
  const g = new THREE.Group();
  const stripes = trainStripes();
  stripes.wrapS = THREE.RepeatWrapping;
  stripes.repeat.set(1 / L, 1 / H); stripes.offset.set(0.5, 0);
  const sides = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.32, metalness: 0.12 });
  const shell = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: "#d4d1ca", roughness: 0.5, metalness: 0.2 });
  const glass = new THREE.MeshPhysicalMaterial({ color: "#16212a", roughness: 0.06, metalness: 0.55, clearcoat: 1 });
  const frame = new THREE.MeshStandardMaterial({ color: "#2b2e31", roughness: 0.5 });
  const leafMat = new THREE.MeshStandardMaterial({ color: "#2f5f4e", roughness: 0.4, metalness: 0.15 });
  const inside = new THREE.MeshBasicMaterial({ color: "#1a1714" });
  const steel = new THREE.MeshStandardMaterial({ color: "#3a3b3d", roughness: 0.55, metalness: 0.6 });
  const lamp = new THREE.MeshStandardMaterial({ color: "#d9d3c2", emissive: "#fff0c8", emissiveIntensity: 0.3, roughness: 0.2 });
  const doors: { leaves: THREE.Mesh[]; side: number }[] = [];
  for (let v = 0; v < 3; v++) {
    const car = new THREE.Group();
    const nose = v !== 1;
    const geo = new THREE.ExtrudeGeometry(carProfile(nose), { depth: W - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 5, curveSegments: 24 });
    geo.rotateY(-Math.PI / 2).translate((W - 2 * bev) / 2, 0, 0);
    geo.computeVertexNormals();
    {
      const pos = geo.getAttribute("position"), col: number[] = [];
      const cream = new THREE.Color("#e3dfd5"), green = new THREE.Color("#2f5f4e"), screen = new THREE.Color("#0e1418");
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i), z = pos.getZ(i);
        const c = nose && z > L / 2 - 0.2 ? (y > 0.98 && y < H - 0.3 ? screen : y < 0.98 ? green : cream) : cream;
        col.push(c.r, c.g, c.b);
      }
      geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    }
    const body = new THREE.Mesh(geo, [sides, shell]);
    body.position.y = BASE; body.castShadow = true; body.receiveShadow = true;
    car.add(body);
    // windows and doors on both sides
    for (const side of [-1, 1]) {
      const xw = side * (W / 2 + 0.012);
      const place = (m: THREE.Mesh, z: number, y: number, dx = 0) => { m.position.set(xw + side * dx, BASE + y, z); m.rotation.y = side * Math.PI / 2; car.add(m); return m; };
      const winZ = nose ? [-4.6, -2.8, -1.0, 0.8, 4.6] : [-4.6, -2.8, -1.0, 0.8, 4.6];
      for (const z of winZ) {
        place(new THREE.Mesh(roundedRect(1.5, 1.12, 0.22), frame), z, 1.95);
        place(new THREE.Mesh(roundedRect(1.36, 0.98, 0.18), glass), z, 1.95, 0.004);
      }
      // the door: a dark doorway behind two green leaves that slide apart
      place(new THREE.Mesh(roundedRect(1.42, 2.36, 0.14), frame), DOOR_Z, 1.27);
      place(new THREE.Mesh(roundedRect(1.28, 2.24, 0.1), inside), DOOR_Z, 1.27, 0.003);
      const leaves = [-1, 1].map((k) => {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.03, 2.2, 0.64), leafMat);
        leaf.position.set(xw + side * 0.02, BASE + 1.27, DOOR_Z + k * 0.32);
        const pane = new THREE.Mesh(roundedRect(0.4, 0.8, 0.1), glass);
        pane.position.set(side * 0.017, 0.4, 0); pane.rotation.y = side * Math.PI / 2;
        leaf.add(pane);
        leaf.userData.closedZ = leaf.position.z; leaf.userData.k = k;
        car.add(leaf);
        return leaf;
      });
      // a step under the door, to get on from the platform
      const step = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 1.4), steel);
      step.position.set(side * (W / 2 + 0.22), BASE + 0.06, DOOR_Z); step.castShadow = true; car.add(step);
      if (v === 1) doors.push({ leaves, side });
    }
    // bogies with real round wheels, a skirt, roof units
    for (const bz of [-L / 2 + 2.3, L / 2 - 2.3]) {
      const bogie = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.38, 2.6), steel);
      bogie.position.set(0, 0.62, bz); car.add(bogie);
      for (const wz of [-0.85, 0.85]) for (const wx of [-0.72, 0.72]) {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.14, 28).rotateZ(Math.PI / 2), steel);
        wheel.position.set(wx, 0.42, bz + wz); car.add(wheel);
      }
    }
    for (const rz of [-3.2, 3.2]) {
      const unit = new THREE.Mesh(new THREE.CapsuleGeometry(0.32, 1.6, 6, 16).rotateX(Math.PI / 2).scale(2.2, 0.7, 1), roofMat);
      unit.position.set(0, BASE + H + 0.34, rz); car.add(unit);
    }
    if (nose) {
      // headlamps, low on the nose
      for (const lx of [-0.85, 0.85]) {
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.14, 24), lamp);
        l.position.set(lx, BASE + 0.62, L / 2 + 1.2); l.rotation.x = -0.12; car.add(l);
      }
    }
    if (v < 2) {
      const gang = new THREE.Mesh(new THREE.BoxGeometry(2.0, 2.6, GAP - L + 0.4), frame);
      gang.position.set(0, BASE + 1.45, -L / 2 - (GAP - L) / 2); car.add(gang);
    }
    car.position.z = -v * GAP;
    if (v === 2) car.rotation.y = Math.PI; // the last car's nose looks backwards
    g.add(car);
  }
  g.userData.doors = doors;
  return g;
}
// 0 closed, 1 open: the leaves slide apart along the car
function setTrainDoors(g: THREE.Group, open: number) {
  for (const d of g.userData.doors as { leaves: THREE.Mesh[] }[]) for (const leaf of d.leaves) leaf.position.z = (leaf.userData.closedZ as number) + (leaf.userData.k as number) * 0.62 * open;
}
const NO_TRAIN_MESSAGES = [
  "Avui no passa cap tren.",
  "El tren no passarà. Com gairebé sempre.",
  "Tren suprimit. Potser demà.",
  "Hi ha un retard indeterminat. Molt indeterminat.",
];
const boardingHint="Arriba el tren! Puja-hi (E) i tria on vols anar.";
function waitForTrain() {
  const e = canStation.value;
  if (!e) return;
  if (train && !train.boarded && train.e === e && train.t > train.arrive && train.t < train.arrive + 20) { openStationChoice(); return; }
  if (train || waitingForTrain.value) return;
  if (e.zone === SURPRISE_TRAIN_ZONE) {
    say("Passa un tren al dia i l'hora és una sorpresa. Si t'agraden les aventures, espera't.");
    waitingForTrain.value = true;
    waitUntil = time + 25 + Math.random() * 70; // the surprise
    return;
  }
  if (Math.random() < 0.12) {
    say("Sembla que s'acosta alguna cosa…");
    waitingForTrain.value = true;
    waitUntil = time + 8 + Math.random() * 12;
  } else say(NO_TRAIN_MESSAGES[Math.floor(Math.random() * NO_TRAIN_MESSAGES.length)]!);
}
function trainArrives(e: Station) {
  if (train) return;
  const g = (trainModel ??= buildTrain());
  g.visible=true;
  setTrainDoors(g,0);
  trainPosition(g,e,e.g.position.y,-90+TRAIN.STOP);
  if (!g.parent) scene.add(g);
  train = { g, e, t: 0, arrive: 7, boarded: false };
  waitingForTrain.value=true;
}
// choosing where to go: the train waits while you choose
const choosingStation = ref(false);
const stationChoices = shallowRef<Station[]>([]);
const stationPick = ref(0);
let padStickBefore = false;
function openStationChoice() {
  if (!train) return;
  releaseKeys();
  if (notice.value===boardingHint) notice.value="";
  stationChoices.value = stations.filter((x) => x !== train!.e).sort((p, q) => Math.hypot(p.x - player.x, p.z - player.z) - Math.hypot(q.x - player.x, q.z - player.z));
  stationPick.value = 0;
  choosingStation.value = true;
}
function pickStation(dest: Station) {
  choosingStation.value = false;
  startRide(dest);
}
// getting on: the camera stays on the platform, as if you were seeing yourself off. The little one walks to the door,
// hops in, turns round, and shyly waves goodbye with its little hand; the doors close and the train pulls away.
type Ride = { hidden: boolean; inside: THREE.Vector3; dest: Station; ori: Station; phase: "walk" | "hop" | "wave" | "close" | "go" | "fade"; t: number; from: THREE.Vector3; edge: THREE.Vector3; door: THREE.Vector3; cam: THREE.Vector3; pos: THREE.Vector3; face: number; walking: boolean };
let ride: Ride | null = null;
const riding = ref(false);
function startRide(dest: Station) {
  if (!train) return;
  if (roll) stopRoll();
  if (surf) stopSurf();
  if (mount) mountOrDismount();
  if (mount) return;
  train.boarded = true;
  waitingForTrain.value = false;
  const g = train.g, { W, GAP, DOOR_Z } = TRAIN;
  g.updateMatrixWorld(true);
  const lz = -GAP + DOOR_Z; // the middle car's door, on the platform side
  const door = g.localToWorld(new THREE.Vector3(-W / 2 - 0.36, TRAIN.BASE + 0.1, lz)); // on the step, just outside the doorway
  const edge = g.localToWorld(new THREE.Vector3(-W / 2 - 0.55, 0, lz));
  edge.y = heightAt(train.e.x, train.e.z) + 0.5; // the platform's top
  // a few steps down the platform, past the canopy so no post gets in the way: you stay there and see yourself off
  const cam = g.localToWorld(new THREE.Vector3(-5.6, 0, lz - 3.4));
  cam.y = edge.y + 1.35;
  const insideDoor = g.localToWorld(new THREE.Vector3(-W / 2 + 0.55, TRAIN.BASE + 0.1, lz));
  ride = { hidden: false, inside: insideDoor, dest, ori: train.e, phase: "walk", t: 0, from: new THREE.Vector3(player.x, player.y, player.z), edge, door, cam, pos: new THREE.Vector3(player.x, player.y, player.z), face: player.dir, walking: true };
  riding.value = true;
}
function updateRide(dt: number) {
  if (!ride || !train) return;
  const r = ride;
  const h = Math.max(0, Math.min(0.1, dt)); // a steady step, whatever the frame did
  r.t += h;
  const ease = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
  const toCam = Math.atan2(r.cam.x - r.door.x, r.cam.z - r.door.z);
  if (r.phase === "walk") {
    const d = r.from.distanceTo(r.edge), dur = Math.min(3, Math.max(0.5, d / 3.2)), k = Math.min(1, r.t / dur);
    r.pos.lerpVectors(r.from, r.edge, k);
    r.pos.y = Math.max(surfaceHeight(r.pos.x,r.pos.z),platformFloor(r.pos.x,r.pos.z,heightAt));
    r.face = Math.atan2(r.edge.x - r.from.x, r.edge.z - r.from.z);
    r.walking = true;
    if (k >= 1) { r.phase = "hop"; r.t = 0; }
  } else if (r.phase === "hop") {
    const k = Math.min(1, r.t / 0.45);
    r.pos.lerpVectors(r.edge, r.door, k);
    r.pos.y += Math.sin(Math.PI * k) * 0.55;
    r.face = Math.atan2(r.door.x - r.edge.x, r.door.z - r.edge.z);
    r.walking = false;
    if (k >= 1) { r.phase = "wave"; r.t = 0; }
  } else if (r.phase === "wave") {
    // it turns to you, hesitates, starts the wave, stops halfway, and then dares
    r.pos.copy(r.door);
    const turn = Math.min(1, r.t / 0.5);
    const from = Math.atan2(r.door.x - r.edge.x, r.door.z - r.edge.z);
    let dA = toCam - from; dA = Math.atan2(Math.sin(dA), Math.cos(dA));
    r.face = from + dA * ease(turn);
    if (character) {
      const t = r.t;
      character.wave.k = t < 0.7 ? 0 : t < 1.1 ? ease((t - 0.7) / 0.4) * 0.45 : t < 1.5 ? 0.45 - ease((t - 1.1) / 0.4) * 0.15 : Math.min(1, 0.3 + ease((t - 1.5) / 0.5) * 0.7);
      character.wave.on = t > 0.6;
    }
    if (r.t > 4.2) { r.phase = "close"; r.t = 0; }
  } else if (r.phase === "close") {
    // a last look, and it shuffles back inside; then the doors close
    if (character) { character.wave.k = Math.max(0, 1 - r.t / 0.3); character.wave.on = r.t < 0.3; }
    r.pos.lerpVectors(r.door, r.inside, ease((r.t - 0.25) / 0.45));
    r.walking = r.t > 0.25 && r.t < 0.7;
    r.hidden = r.t > 0.7;
    setTrainDoors(train.g, 1 - ease((r.t - 0.7) / 0.8));
    if (r.t > 1.7) { r.phase = "go"; r.t = 0; train.t = train.arrive + 20.15; }
  } else if (r.phase === "go") {
    train.t += h;
    const k = train.t - train.arrive - 20, e = train.e;
    trainPosition(train.g,e,e.g.position.y,.9*k*k+TRAIN.STOP);
    if (r.t > 3.6) white.value = Math.min(1, (r.t - 3.6) / 0.7);
    if (r.t > 4.4) { r.phase = "fade"; r.t = 0; arriveAt(r.dest, r.ori); }
  }
  // the player is where the little one is, so whatever follows the player (its shadow, its things) stays with it
  if (r.phase !== "fade") { player.x = r.pos.x; player.z = r.pos.z; player.y = r.pos.y; player.vy = 0; player.grounded = true; }
  if (r.phase === "fade") {
    white.value = Math.max(0, 1 - r.t / 0.9);
    if (r.t > 0.9) { white.value = 0; ride = null; riding.value = false; }
  }
}
// you get off at the other station: you're on the platform and the train goes on its way behind you
function arriveAt(dest: Station, ori: Station) {
  // Step out beside the same door used to board, beyond the bench and canopy.
  [player.x,player.z]=dest.point(-2.16,TRAIN.STOP-TRAIN.GAP+TRAIN.DOOR_Z);
  player.y = platformFloor(player.x,player.z,heightAt);
  player.vy = 0; player.grounded = false; player.goal = null;
  player.dir = dest.dir + Math.PI / 2;
  for (const m of pets.value) { if (m !== companion.value) continue; m.x = player.x + 1.5; m.z = player.z + 1.5; m.obj = [m.x, m.z]; }
  if (character) { character.group.visible = true; character.wave.on = false; }
  const g=train!.g;
  setTrainDoors(g,0);
  trainPosition(g,dest,dest.g.position.y,TRAIN.STOP);
  train = { g, e: dest, t: 0, arrive: 7, boarded: false };
  train.t = train.arrive + 20.15; // already leaving
  say(`Has baixat a l'estació: ${dest.name}. ${ori.zone === SURPRISE_TRAIN_ZONE ? "Quina aventura." : ""}`.trim());
  saveGame();
}
function updateTrain(dt: number) {
  if (waitingForTrain.value && !train) {
    const e = stations.find((x) => Math.hypot(x.x - player.x, x.z - player.z) < 14);
    if (!e) { waitingForTrain.value = false; say("Te n'has anat de l'estació. El tren, si passa, passarà sense tu."); }
    else if (time > waitUntil) trainArrives(e);
  }
  const stopped = !!train && !train.boarded && train.t > train.arrive && train.t < train.arrive + 20;
  if (trainStopped.value !== stopped) {
    trainStopped.value = stopped;
    if (stopped && canStation.value === train?.e) say(boardingHint);
  }
  if (!canStation.value && notice.value===boardingHint) notice.value="";
  updateRide(dt);
  if (!train || train.boarded) return;
  const priorTime=train.t;
  if (!choosingStation.value) train.t += dt;
  // the doors open once it has stopped, and close just before it leaves
  setTrainDoors(train.g, train.t < train.arrive ? 0 : train.t < train.arrive + 0.8 ? (train.t - train.arrive) / 0.8 : train.t < train.arrive + 19 ? 1 : Math.max(0, 1 - (train.t - train.arrive - 19) / 0.8));
  const e = train.e;
  // it arrives braking, waits 20 s and leaves
  let z: number;
  if (train.t < train.arrive) { const k = train.t / train.arrive; z = -90 * (1 - k) * (1 - k); }
  else if (train.t < train.arrive + 20) z = 0;
  else { const k = train.t - train.arrive - 20; z = 0.9 * k * k; }
  trainPosition(train.g,e,e.g.position.y,z+TRAIN.STOP);
  if (train.t > train.arrive + 20 && priorTime <= train.arrive + 20) { say("El tren ha marxat sense tu."); waitingForTrain.value = false; }
  if (train.t > train.arrive + 34) { train.g.visible=false; train = null; }
}
let rtDoor: THREE.WebGLRenderTarget | null = null;
let rtWindow: THREE.WebGLRenderTarget | null = null;
let outsideLight: OutsideLight | null = null;
const doorCam = new THREE.PerspectiveCamera(62, INTERIOR.door / INTERIOR.doorAlt, .3, 1600);
const windowCam = new THREE.PerspectiveCamera(56, .9 * INTERIOR.scale / 1.1, .3, 1600);
function photoOfOutside(l: Place) {
  if (!renderer || !house) return;
  const gl = renderer;
  const options = { resolveDepthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter };
  rtDoor ||= new THREE.WebGLRenderTarget(576, 668, { ...options, samples: 4 });
  rtWindow ||= new THREE.WebGLRenderTarget(352, 320, options);
  const [px, pz] = doorOf(l);
  const y = surfaceHeight(px, pz) + 1.6;
  doorCam.position.set(px, y, pz - .6);
  doorCam.lookAt(px, y - .15, pz + 10);
  const wx = windowX(px, l.zone === "fonaments" ? MASIA_SOLIDS : PLACE_SIZE[l.zone]!.solids);
  const wz = l.pos[1] - .8 * INTERIOR.scale;
  const wy = Math.max(y + .1, surfaceHeight(wx, wz) + 1.25);
  windowCam.position.set(wx, wy, wz);
  windowCam.lookAt(wx - 10, wy - .6, wz);

  // The outside is normally hidden while in a room. Never draw the panes
  // into their own textures, or leave the room hidden if a render fails.
  const previous = gl.getRenderTarget();
  const visibility = new Map<THREE.Object3D, boolean>();
  const show = (object: THREE.Object3D | undefined, visible: boolean) => {
    if (!object) return;
    visibility.set(object, object.visible);
    object.visible = visible;
  };
  const oldSky = dome?.mesh.position.clone(), oldStars = stars?.points.position.clone();
  try {
    show(character?.group, false);
    show(house.group, false);
    show(hearth?.group, false);
    show(occlusion.depth?.root, false);
    show(world.group, true);
    show(dome?.mesh, true);
    for (const o of [realForest?.group, realRocks?.group, grass?.mesh, forestFloor?.group]) {
      if (o?.userData.hiddenInside) show(o, true);
    }
    followLight(world.sun, sky.dir, doorCam.position, !!occlusion.depth);
    gl.shadowMap.needsUpdate = true;
    const take = (cam: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, pane: THREE.MeshBasicMaterial) => {
      cam.updateMatrixWorld();
      dome?.mesh.position.copy(cam.position);
      stars?.points.position.copy(cam.position);
      // The tree and terrain lists for the entering player face the opposite way.
      farmCover.update(cam.position, farm?.root.position);
      world.ground.frame(cam, farmCover);
      if (grass?.mesh.visible) grass.frame(cam, farmCover);
      frameScenery(cam, undefined, undefined, realForest?.group, realRocks?.group, forestFloor?.group);
      gl.setRenderTarget(target);
      gl.render(scene, cam);
      if (pane.map !== target.texture) {
        pane.map = target.texture;
        pane.color.set(0xffffff);
        pane.needsUpdate = true;
      }
    };
    take(doorCam, rtDoor, house.group.userData.door.material);
    take(windowCam, rtWindow, house.group.userData.windowPane);
    outsideLight = { sun: sky.sun, dusk: sky.dusk, cloud: cloudCover };
  } finally {
    gl.setRenderTarget(previous);
    for (const [object, wasVisible] of visibility) object.visible = wasVisible;
    if (oldSky) dome?.mesh.position.copy(oldSky);
    if (oldStars) stars?.points.position.copy(oldStars);
    followLight(world.sun, sky.dir, player, !!occlusion.depth);
    gl.shadowMap.needsUpdate = true;
  }
}
const roomAnnouncement = (name: string) => `Ets a dins de «${name}». Per sortir, la porta.`;
const announcingRoom = computed(() => inside.value && safe.value?.place?.id === inside.value.id &&
  notice.value === roomAnnouncement(inside.value.name));
function enter(l: Place) {
  if (mount) return;
  photoOfOutside(l);
  const workshop = house?.furnish(l.id);
  inside.value = l;
  lastHouse = l;
  player.x = INTERIOR.x; player.z = INTERIOR.z + INTERIOR.backdrop / 2 - 2.6; player.y = INTERIOR.y;
  // In portrait the tools would otherwise be entirely off the left edge.
  // Frame the workbench on entry only. Subsequent camera input stays free.
  azimuth = workshop ? .37 * (1 - THREE.MathUtils.smoothstep(camera.aspect, .48, .85)) : 0;
  player.dir = Math.PI + azimuth;
  player.goal = null;
  camera.position.set(player.x, player.y + 2.4, player.z + 2.5);
  say(roomAnnouncement(l.name));
  lastSafe = "";
}
const canSleep = shallowRef(false);
const sleepToDawn = ref(false);
// what each animal likes to eat
const LIKES: Partial<Record<Species, Food[]>> = {
  boar: ["chestnut", "hazelnut", "mushroom", "strawberryTree"],
  roeDeer: ["blackberry", "strawberry", "strawberryTree"],
  fox: ["blackberry", "strawberryTree", "strawberry"],
  squirrel: ["hazelnut", "chestnut"],
  badger: ["mushroom", "blackberry", "strawberry"],
  genet: ["strawberryTree", "blackberry"],
};
const ANIMAL_NAME: Partial<Record<Species, string>> = { goat: "cabra", boar: "senglar", roeDeer: "cabirol", fox: "guineu", squirrel: "esquirol", badger: "teixó", genet: "geneta" };
const RIDEABLE: Species[] = ["boar", "roeDeer"];
const canFeed = shallowRef<null | { f: Beast; pantry: Food }>(null);
const canMount = shallowRef<Beast | null>(null);
// the pen: pets left there stay inside (they wander within the fence) until you take them back
function putInPen(f: Beast, st: Site, restoring = false) {
  f.wild = f.wild || { house: f.house, radius: f.radius };
  // Spread the animals around the inside, leaving the gate clear. Prefer
  // the largest remaining gap, including after a swap or a reload.
  const occupied = fauna.filter(o => o !== f && o.pen === st.id);
  let best = -1;
  for (let i=1;i<12;i++) {
    const a=st.rot+i*Math.PI/6, x=st.x+Math.sin(a)*1.78, z=st.z+Math.cos(a)*1.78;
    let gap=(x-player.x)**2+(z-player.z)**2;
    for (const other of occupied) gap=Math.min(gap,(x-other.house[0])**2+(z-other.house[1])**2);
    if (gap>best) { best=gap; f.house=[x,z]; }
  }
  f.pen = st.id;
  f.radius = .64;
  f.fleeing = false;
  f.obj = [f.house[0],f.house[1]];
  if (restoring || f.flock === undefined) {
    [f.x,f.z] = f.obj;
    f.a.group.rotation.y = Math.atan2(st.x-f.x,st.z-f.z);
  }
}
// the pets you left in a pen are still there when you come back to the game
let savedNames: unknown[] = [], savedPens: unknown[] = [];
let savedFriends: string[] = [], savedActive: number | undefined;
let savedPenned: [string, string][] = [];
function restorePenned(tries = 0) {
  if (!savedPenned.length && !savedFriends.length) return;
  if (!fauna.length) { if (tries < 30) setTimeout(() => restorePenned(tries + 1), 1000); return; }
  for (const [species, penId] of savedPenned) {
    const st = sites.find((o) => o.id === penId && o.bp === "pen");
    const f = fauna.find((o) => o.a.species === species && !o.pet && !o.pen);
    if (!st || !f) continue;
    putInPen(f, st, true);
    if (f.flock !== undefined) { f.paid = true; continue; } // a goat is not a pet: it just lives there
    f.pet = true; f.trust = 99;
  }
  const restored = restoreCompanions(fauna, savedFriends, savedActive, savedNames, savedPens);
  pets.value = restored.members;
  companion.value = restored.active;
  savedPenned = []; savedFriends = []; savedNames = []; savedPens = [];
}
// The gate has a local roster. The global Animals panel still lets you
// recall any one friend, even when you haven't built a pen.
const penFriends = computed(() => {
  const pen = canPen.value;
  return pen ? pets.value.filter(m => m.pen === pen.st.id) : [];
});
function nearbyPen(x: number, z: number, radius: number) {
  let nearest: Site | null = null, best = radius*radius;
  for (const st of pens) {
    const d = (st.x-x)**2 + (st.z-z)**2;
    if (d >= best || st.owner || !siteDone(st)) continue;
    nearest = st;
    best = d;
  }
  return nearest;
}
function currentPen() {
  const st = canPen.value?.st;
  if (!st || mount || !canHandlePet() || nearbyPen(player.x,player.z,PEN_R+3) !== st) return null;
  return st;
}
function usePen() {
  if (!currentPen()) return;
  toggleAnimals();
  penPage.value = true;
}
function finishPen() {
  backpackOpen.value = false;
  canPen.value = null;
  pets.value = [...pets.value];
  saveGame();
}
function leaveCompanion() {
  const st = currentPen(), f = companion.value;
  if (!st || !f || f.pen) return;
  stopTrail();
  putInPen(f,st);
  companion.value = null;
  canMount.value = null;
  say(animalLabel(f) + " es queda al tancat.");
  finishPen();
}
function swapAtPen(f: Beast) {
  const st = currentPen();
  if (!st || f.pen !== st.id || !pets.value.includes(f)) return;
  chooseCompanion(f,st);
}
function releaseGoats() {
  const st = currentPen();
  if (!st) return;
  const goats = fauna.filter(f => f.pen === st.id && f.flock !== undefined);
  const sx = Math.sin(st.rot), sz = Math.cos(st.rot);
  // Cross the real opening before scattering, without getting counted
  // as a new arrival on the next frame.
  goats.forEach((f,i) => {
    f.pen = undefined;
    f.exitPen = { gate:[st.x+sx*(PEN_R-.22),st.z+sz*(PEN_R-.22)], start:time+i*.9, passed:false };
    f.obj = [f.x,f.z];
    const spread = (i-(goats.length-1)/2)*1.5;
    f.house = [st.x+sx*(PEN_R+7)+sz*spread,st.z+sz*(PEN_R+7)-sx*spread];
    f.radius = 4;
  });
  finishPen();
}
const pets = shallowRef<Beast[]>([]);
let mount: Beast | null = null;
const mounted = ref(false);
const companion = shallowRef<Beast | null>(null);
const feeding = shallowRef<Beast | null>(null);
const animalHint = ref("");
const petsText = computed(() => companion.value && pets.value.includes(companion.value) ? animalLabel(companion.value) + " t’acompanya" : "");
function canHandlePet() {
  return !inside.value && !feedAnim && !sleeping.value && !surf && !ride && !roll && !fainting &&
    player.grounded && !placing.value && !fishing;
}
function chooseCompanion(f: Beast | null, exchange?: Site) {
  if (!canHandlePet()) {
    say("Atura’t a terra ferma per canviar d’animal.");
    return;
  }
  if (mount) mountOrDismount();
  if (mount) return;
  if (f) {
    let spot: [number, number] | null = null;
    for (let i = 0; i < 12; i++) {
      const a = player.dir + i * Math.PI * 5 / 6;
      const [x,z] = resolveCollision(player.x + 2.45*Math.cos(a), player.z - 2.45*Math.sin(a));
      const gap = Math.hypot(x-player.x,z-player.z);
      if (gap < 1.6 || gap > 3.2 || steepFace(x,z) || waterSurfaceAt(x,z) !== null ||
          Math.abs(surfaceHeight(x,z)-player.y)>1.65 || !traversable(player.x,player.z,x,z,player.y,surfaceHeight)) continue;
      spot = [x,z]; break;
    }
    if (!spot) { say("Busca un espai obert on pugui venir l’animal."); return; }
    // Only store the outgoing friend once the new arrival has a safe spot.
    stopTrail();
    if (f.pen) {
      f.pen = undefined;
      if (exchange && companion.value) putInPen(companion.value,exchange);
      if (f.wild) { f.house = f.wild.house; f.radius = f.wild.radius; }
      pets.value = [...pets.value];
      canPen.value = null;
    }
    [f.x,f.z] = spot;
    f.obj = spot;
    f.a.group.rotation.y = player.dir;
  }
  if (!f) stopTrail();
  companion.value = f;
  if (exchange) backpackOpen.value = false;
  canMount.value = null;
  say(f ? petsText.value + "." : "Animal desat. El pots tornar a cridar a Animals.");
  saveGame();
}
const trail = shallowRef<(Trail<Pickup> & { pet: Beast; until: number }) | null>(null);
function stopTrail() {
  const f = trail.value?.pet;
  if (!f) return;
  f.a.eat.on = false;
  f.fleeing = false;
  f.obj = [f.x,f.z];
  trail.value = null;
}
function trailGround(x: number, z: number) {
  if (waterSurfaceAt(x,z) !== null || Math.abs(x) >= WORLD.W/2-10 || Math.abs(z) >= WORLD.D/2-10) return null;
  const [u,v] = staticCollision(x,z,0);
  if (u !== x || v !== z) return null;
  // Cabin walls have their own collision system outside the static grid.
  for (const st of homes) if (Math.abs(x-st.x)<6 && Math.abs(z-st.z)<6) return null;
  const y = surfaceHeight(x,z);
  return y < 90 ? y : null;
}
function requestTrail(f: Beast) {
  if (f !== companion.value || f.pen || mount) return;
  backpackOpen.value = false;
  if (trail.value) { stopTrail(); return; }
  if (!canHandlePet()) { say("Atura’t a terra ferma per buscar."); return; }
  const route = findTrail(f.a.species,MOUTH[f.a.species] ?? .5,f,player,pickups,trailGround);
  if (!route) { say("Cap rastre a prop. Prova-ho en un altre indret."); return; }
  trail.value = { ...route, pet:f, until:time+24 };
}
function followTrail(f: Beast, route: Trail<Pickup>, dt: number) {
  const { target, stop } = route;
  if (route.via && Math.hypot(f.x-route.via[0],f.z-route.via[1])<.12) route.via = null;
  f.obj = route.via ?? stop;
  const gap = Math.hypot(f.x-f.obj[0],f.z-f.obj[1]);
  f.fleeing = gap > 2.4;
  // Lower the muzzle towards the actual find. Leave it for the player.
  if (!route.via && gap < .12) {
    const turn = Math.atan2(target.x-f.x,target.z-f.z)-f.a.group.rotation.y;
    f.a.group.rotation.y += Math.atan2(Math.sin(turn),Math.cos(turn))*Math.min(1,dt*7);
    f.a.eat.on = Math.cos(turn)>.9 && Math.sin(time*3)>-.3;
  } else f.a.eat.on = false;
}
function tracked(kind: PickupType) {
  return !inside.value && specialty(companion.value?.a.species)?.finds.includes(kind);
}
const materials = computed(() => [
  { k: "branch" as const, name: "Branques", n: branches.value },
  { k: "stone" as const, name: "Pedres", n: stones.value },
  { k: "trunk" as const, name: "Troncs", n: logs.value },
]);
const detail = computed(() => {
  const k = selected.value;
  if (!k) return null;
  if (k === "branch") return { k, name: "Branques", n: branches.value, lines: ["Un refugi costa 12 branques i 3 pedres."], edible: false, giveable: false };
  if (k === "stone") return { k, name: "Pedres", n: stones.value, lines: ["Un refugi costa 12 branques i 3 pedres.", "Amb la T en llences una."], edible: false, giveable: false };
  if (k === "trunk") return { k, name: "Troncs", n: logs.value, lines: ["Els aconsegueixes talant arbres (mantén la E)."], edible: false, giveable: false };
  const animals = (Object.keys(LIKES) as Species[]).filter((e) => (LIKES[e] as Dish[]).includes(k)).map((e) => ANIMAL_NAME[e]);
  const [fuel, healing] = meals[k];
  const gain = serving(k, bodyEnergy.value, health.value);
  const lines = [`Aporta fins a ${fuel} d’energia i ${healing} de salut.`, SEASON_NOTE[k]];
  if (pantry[k] > 0) lines.unshift(full.value ? "Ja tens les dues barres plenes." :
    `Si menges ara · Energia ${Math.round(bodyEnergy.value + gain.energy)}/100 · Salut ${health.value + gain.health}/100`);
  if (animals.length) lines.push(`Els agrada a: ${animals.join(", ")}.`);
  const giveable = !!canFeed.value && ((LIKES[canFeed.value.f.a.species] || []) as Dish[]).includes(k) && pantry[k] > 0;
  return { k, name: FOOD_NAME[k][1], n: pantry[k], lines, edible: true, giveable };
});
function speciesLabel(f: Beast) {
  return (ANIMAL_NAME[f.a.species] || f.a.species).replace(/^./, c => c.toUpperCase());
}
function animalLabel(f: Beast) {
  return f.nickname || speciesLabel(f);
}
const naming = shallowRef<Beast | null>(null);
const nameDraft = ref("");
watch([backpackOpen, animalPage], () => { naming.value = null; });
function editName(f: Beast) {
  nameDraft.value = f.nickname || "";
  naming.value = f;
}
function saveName(f: Beast) {
  f.nickname = petName(nameDraft.value);
  naming.value = null;
  pets.value = [...pets.value];
  saveGame();
}
// giving food: you set it down in front of the animal, it steps up, lowers its head and eats it in two bites
type FeedAnim = { f: Beast; food: THREE.Object3D; from: THREE.Vector3; fx: number; fz: number; t: number; eaten: number; meal: Food };
let feedAnim: FeedAnim | null = null;
const offerFrame = new THREE.Vector2();
let portraitFocus = 0, roomPitch = 0;
// how far in front of its middle each animal's mouth is when its head is down
const MOUTH: Partial<Record<Species, number>> = { boar: 1.6, goat: 1.1, roeDeer: 1.26, fox: 0.55, badger: 0.52, genet: 0.38, squirrel: 0.17 };
function feedAnimal(which?: Food) {
  const p0 = canFeed.value;
  if (!p0 || feedAnim) return;
  const p = { f: p0.f, pantry: which || p0.pantry };
  if (pantry[p.pantry] <= 0 || p.f.pet || mount || !LIKES[p.f.a.species]?.includes(p.pantry)) return;
  pantry[p.pantry]--;
  const f = p.f;
  f.fleeing = false;
  f.obj = [f.x, f.z];
  crouchKey = 0.45;
  player.dir = Math.atan2(f.x - player.x, f.z - player.z);
  player.goal = null;
  canFeed.value = null;
  canMount.value = null;
  feeding.value = f;
  backpackOpen.value = false;
  // the food leaves your hand and lands between the two of you
  const d = Math.hypot(f.x - player.x, f.z - player.z);
  const ux = d > .01 ? (f.x - player.x)/d : Math.sin(player.dir), uz = d > .01 ? (f.z - player.z)/d : Math.cos(player.dir);
  const offer = d < .1 ? 1.22 : Math.min(d * .75, THREE.MathUtils.clamp(d - (MOUTH[f.a.species] ?? .5), 1.22, 1.6));
  // a handful of it: whatever the thing looks like where it grows, here it is a mouthful
  const piece = pickupWithCleanup(p.pantry as PickupType);
  piece.position.set(0, 0, 0); piece.rotation.set(0, 0, 0); piece.scale.setScalar(1);
  const box3 = new THREE.Box3().setFromObject(piece), size = box3.getSize(new THREE.Vector3()), mid = box3.getCenter(new THREE.Vector3());
  const fit = 0.2 / Math.max(0.05, size.x, size.y, size.z);
  piece.scale.setScalar(fit);
  piece.position.set(-mid.x * fit, -box3.min.y * fit, -mid.z * fit);
  const food = new THREE.Group();
  food.add(piece);
  // Both a completed bite and a cancelled offer retire the local instances.
  // Never dispose the foliage and fruit shared by the remaining bushes.
  food.addEventListener("removed", () => piece.removeFromParent());
  let from = new THREE.Vector3(player.x + ux * 0.4, player.y + 0.6, player.z + uz * 0.4);
  if (character) { character.group.updateMatrixWorld(true); from = character.grip.getWorldPosition(new THREE.Vector3()); }
  food.position.copy(from);
  scene.add(food);
  f.feeding = true;
  feedAnim = { f, food, from, fx: player.x + ux * offer, fz: player.z + uz * offer, t: 0, eaten: 0, meal: p.pantry };
}
function updateFeeding(dt: number) {
  const a = feedAnim;
  if (!a) return;
  const f = a.f;
  a.t += dt;
  const ground = heightAt(a.fx, a.fz);
  // the food arcs from the hand to the ground
  const k = Math.min(1, a.t / 0.4);
  if (a.eaten === 0) a.food.position.set(a.from.x + (a.fx - a.from.x) * k, a.from.y + (ground + 0.06 - a.from.y) * k + Math.sin(k * Math.PI) * 0.25, a.from.z + (a.fz - a.from.z) * k);
  // the animal steps up until its mouth is over the food, turning towards it as it comes
  const dx = a.fx - f.x, dz = a.fz - f.z, d = Math.hypot(dx, dz) || 0.001, gap = d - (MOUTH[f.a.species] ?? 0.5);
  const want = Math.atan2(dx, dz), turn = Math.atan2(Math.sin(want - f.a.group.rotation.y), Math.cos(want - f.a.group.rotation.y));
  f.a.group.rotation.y += turn * Math.min(1, dt * 6);
  const moving = Math.abs(gap) > 0.035 && a.eaten === 0;
  if (moving) { const v = Math.sign(gap) * Math.min(Math.abs(gap), Math.max(2.8, f.a.speed * 1.55) * dt); f.x += (dx / d) * v; f.z += (dz / d) * v; }
  f.obj = [f.x, f.z];
  f.a.group.position.set(f.x, heightAt(f.x, f.z), f.z);
  const there = !moving && Math.abs(turn) < .24 && a.t > 0.32;
  if (there && a.eaten < .87) {
    // head down, two bites: the food gets smaller with each
    f.a.eat.on = true;
    const before = Math.floor(a.eaten / .39);
    a.eaten += dt;
    const bites = Math.min(2, Math.floor(a.eaten / .39));
    if (bites > before && a.eaten > .34) spawnDebris(a.fx, ground + 0.1, a.fz, 3, { colors: ["#d9c9a3", "#b89a6a"], speed: 0.8, up: 0.9, size: 0.02 });
    a.food.scale.setScalar(Math.max(0.001, 1 - Math.max(0, a.eaten - .26) / .58));
  } else if (a.eaten >= .87) {
    if (a.food.parent) scene.remove(a.food);
    f.a.eat.on = false;
    a.eaten += dt;
  }
  f.a.animate(time, moving, false, true);
  // done once it has lifted its head again (or if something keeps it from reaching the food)
  if (a.eaten > 1.07 || a.t > 5) {
    if (a.food.parent) scene.remove(a.food);
    f.a.eat.on = false;
    f.feeding = false;
    feedAnim = null;
    feeding.value = null;
    if (a.eaten < .87) {
      pantry[a.meal]++;
      say("No hi ha arribat. Has recuperat el menjar.");
    } else {
      f.pet = true; f.trust = 1;
      pets.value = [...pets.value, f];
      companion.value = f;
      say("Ja confia en tu. S’ha desat a Animals" + hint(" (U)") + "." + (RIDEABLE.includes(f.a.species) ? (touch.value ? " Toca «Munta»." : " Prem R per muntar.") : ""));
    }
    saveGame();
  }
}

function mountOrDismount() {
  if (mount) {
    if (!player.grounded) return;
    const animal = mount;
    let landed = false;
    // Try both sides, checking the same walls and river banks as walking.
    for(const side of [1,-1]) {
      const x=animal.x+side*Math.cos(player.dir)*1.48, z=animal.z-side*Math.sin(player.dir)*1.48;
      const [rx,rz]=resolveCollision(x,z);
      if(!traversable(player.x, player.z, rx, rz, player.y, surfaceHeight) || Math.hypot(rx-animal.x,rz-animal.z)<1.08 || waterSurfaceAt(rx,rz)!==null) continue;
      player.x=rx; player.z=rz; landed = true; break;
    }
    if (!landed) { say("Busca un lloc amb espai per baixar."); return; }
    animal.obj = [animal.x, animal.z];
    animal.a.ride.on = animal.a.ride.airborne = false;
    animal.a.animate(time,false,false);
    mount = null;
    woods.invalidate();
    mounted.value = false;
    player.goal = null;
    say("Has baixat.");
    return;
  }
  const f = canMount.value;
  if (!f || !player.grounded || f.feeding || feedAnim || f !== companion.value || f.pen || inside.value || roll || surf || ride || placing.value || fainting || sleeping.value) return;
  if (!traversable(player.x, player.z, f.x, f.z, player.y, surfaceHeight)) {
    say("Apropa’t a l’animal per un camí sense desnivell.");
    return;
  }
  mount = f;
  woods.invalidate();
  canMount.value = null; canFeed.value = null;
  player.x=f.x; player.z=f.z; player.dir=f.a.group.rotation.y;
  player.goal=null; stepVelocity.x=stepVelocity.z=airJump.vx=airJump.vz=0;
  jump.clear(); crouchKey=0; chopping.value=false;
  f.a.ride.on=true;
  mounted.value = true;
  say(`Muntura · ${animalLabel(f)}. ${touch.value ? "Toca «Baixa» per tornar a peu." : "Prem R per baixar."}`);
}

const canExit = shallowRef(false);
const atDoor = computed(() => !!canEnter.value && !mounted.value || canExit.value);
// Workshops occupy a separate scene. Cross at a frame boundary while
// covered, before selecting either world's geometry for this frame.
let doorTransition: { to: Place | null; progress: number; swapped: boolean } | null = null;
function useDoor() {
  if (canEnter.value && !mount) crossDoor(canEnter.value);
  else if (canExit.value) crossDoor(null);
}
function crossDoor(to: Place | null) {
  if (doorTransition || fainting || mount || sleeping.value) return;
  doorTransition = { to, progress: 0, swapped: false };
  releaseKeys();
  player.goal = null;
}
function advanceDoor(dt: number) {
  if (!doorTransition) return;
  if (fainting) { doorTransition = null; black.value = 0; return; }
  const c = doorTransition;
  if (!c.swapped && (reduced || c.progress >= 1)) {
    if (c.to) enter(c.to); else leaveHouse();
    airJump.vx = airJump.vz = airJump.spin = player.vy = 0;
    airJump.used = false;
    player.grounded = true;
    c.swapped = true;
  }
  c.progress = reduced ? 0 : c.swapped ? Math.max(0,c.progress-dt/.19) : Math.min(1,c.progress+dt/.13);
  black.value = c.progress*c.progress*(3-2*c.progress);
  if (c.swapped && c.progress===0) doorTransition=null;
}
const canCook = shallowRef(false);
// torch: a branch lit at any fire, carried beside you; it lights the night for a few minutes
const TORCH_TIME = 300;
const canTorch = shallowRef(false);
let torch: { group: THREE.Group; fire: Fire; glow: THREE.PointLight; head: THREE.Material; borrowed: boolean; left: number } | null = null;
function lightTorch(source: false | true | "camp" = false) {
  if (torch || fishing || inside.value || (!source && !fireNearby())) return;
  if (source!=="camp") {
    if (branches.value < 1) { say("Per fer una torxa et cal una branca."); return; }
    branches.value--;
  }
  const group = new THREE.Group();
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.95, 8), buildMaterials().wood);
  stick.position.y = 0.47;
  stick.castShadow = true;
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.06, 0.16, 8), new THREE.MeshStandardMaterial({ color: "#2a1d14", roughness: 1 }));
  head.position.y = 0.95;
  // the flame is not inside the leaning stick: it always rises straight up from the tip
  const fire = createFire(0.68);
  fire.light.intensity = 0;
  const glow = new THREE.PointLight("#ffa04a", 14, 18, 1.6);
  glow.position.y = 0.3;
  fire.group.add(glow);
  group.add(stick, head);
  siteLights.add(glow);
  siteLights.add(fire.light);
  scene.add(group, fire.group);
  torch = { group, fire, glow, head:head.material, borrowed:source==="camp", left: TORCH_TIME };
  canTorch.value = false;
  if (source!=="camp") say("Torxa encesa. Crema uns cinc minuts.");
}
/* ---------- fishing ---------- */
const hasRod = ref(false);
const fishCm=ref(0), fishRecord=ref(false);
const fishKind=ref<Catch>("Truita");
const competition=shallowRef<{id:string;end:number;counts:Map<number,number>}>();
const roundLabel=ref("");
const courseStatus=ref("");
function startCup(invite=true, id=crypto.randomUUID() as string) {
  if(competition.value || race || relay || chase || hide || !canFish.value || fishing)return;
  competition.value={id,end:performance.now()+roundMs,counts:new Map([[network.me(),0]])};
  castLine();
  if(!fishing){ competition.value=undefined; return; }
  if(invite)network.emit("fishStart",{id,from:network.me()});
  else network.emit("fishCount",{id,from:network.me(),n:0});
}
const cupInvite=ref<{id:string;until:number;from:number}>();
network.on("fishStart",data=>{
  const msg=data as {id:string;from:number};
  if(!msg || !network.friends.value.has(msg.from) || typeof msg.id!=="string" || msg.id.length>64 || competition.value)return;
  cupInvite.value={...msg,until:performance.now()+roundMs};
});
function joinCup(){
  const invite=cupInvite.value;
  if(!invite || invite.until<performance.now())return;
  startCup(false,invite.id);
  if(competition.value?.id===invite.id){
    competition.value.end=invite.until;competition.value.counts.set(invite.from,0);
    cupInvite.value=undefined;
  }
}
network.on("fishCount",data=>{
  const msg=data as {id:string;from:number;n:number},round=competition.value;
  if(!msg || !round || performance.now()>=round.end || round.id!==msg.id ||
    !network.friends.value.has(msg.from) || !roundScore(msg.n)) return;
  const before=round.counts.get(msg.from);
  if(before!==undefined && before>=msg.n)return;
  round.counts.set(msg.from,msg.n);
  // A late entrant needs the current catch of everyone already competing.
  if(before===undefined && msg.n===0)
    network.emit("fishCount",{id:round.id,from:network.me(),n:round.counts.get(network.me())??0});
});
network.on("reset",()=>{cupInvite.value=undefined;competition.value=undefined;roundLabel.value="";});
function tickCup(now:number){
  if(cupInvite.value && now>=cupInvite.value.until)cupInvite.value=undefined;
  const round=competition.value;
  if(!round)return;
  const mine=round.counts.get(network.me())??0;
  const standings=[...round.counts].sort((a,b)=>b[1]-a[1] || a[0]-b[0]).map(([id,n])=>(id===network.me()?"Tu":network.friends.value.get(id)?.name||"Visitant")+" "+n).join(" · ");
  if(now<round.end){
    roundLabel.value=Math.ceil((round.end-now)/1000)+" s · "+standings;
    return;
  }
  journal.angling=Math.max(journal.angling,mine);
  say("Fi del concurs · "+standings);
  competition.value=undefined;roundLabel.value="";saveGame();
}
const canFish = ref(false), spareRod = ref(false);
const fishLabel = computed(() => hinted(hasRod.value ? "Pesca (P)" : spareRod.value ? "Agafa la canya i pesca (P)" : "Fes-te una canya i pesca (P)"));
function atRack() {
  return !!rack && besideRack(player.x,player.y,player.z,rack.root.position.y);
}
function blockedCast(bank: {x:number; z:number}) {
  if (!rack || Math.abs(player.x-rackPlot[0])>9 || Math.abs(player.z-rackPlot[1])>9) return false;
  const dx=bank.x-player.x, dz=bank.z-player.z, dist=Math.hypot(dx,dz);
  return dist>.01 && clearWalls(rack.solids,player.x,player.z,dx/dist,dz/dist,dist)<dist;
}
let fishing: FishingState | null = null;
let castView: (NonNullable<ReturnType<typeof bankView>> & { angle:number; tilt:number; zoom:number; aspect:number }) | null = null;
let fishHold = false;
let rod: ReturnType<typeof buildRod> | null = null;
const landed=new Map<Catch,THREE.Group>();
let hooked: THREE.Group | null = null;
const fishView = ref<null | { phase: Phase; tension: number; distance: number }>(null);
function fishingSpot() {
  // the river in front of you: the float lands a couple of metres into the water
  const s = nearestRiver(player.x, player.z, 9);
  if (!s || !reachableBank(player,s,waterSurfaceAt,surfaceHeight) || blockedCast(s)) return null;
  const cx = s.x + s.fz * s.u, cz = s.z - s.fx * s.u; // centre of the river beside you
  const side = s.u >= 0 ? 1 : -1;
  const u2 = side * Math.max(0, Math.abs(s.u) - Math.min(2.5, s.halfW * 0.6));
  return { float: new THREE.Vector3(cx - s.fz * u2, s.y, cz + s.fx * u2), bank: new THREE.Vector3(s.x, s.y, s.z) };
}
function castLine() {
  if (fishing || torch || surf || roll || mount || inside.value || stroke || working.value || queuedPiece || placing.value || cooking.value || sleeping.value) return;
  const spot = fishingSpot();
  if (!spot) { say("Per pescar, posa't a la vora d'un riu."); return; }
  const feeding = atRack();
  if (!hasRod.value) {
    if (!feeding) {
      if (branches.value < 1) { say("Per fer-te una canya et cal una branca."); return; }
      branches.value--;
      say("T'has fet una canya amb una branca llarga i un fil.");
    }
    hasRod.value = true;
    if (rack) rack.rod.visible=false;
    saveGame();
  }
  if (!rod) { rod = buildRod(buildMaterials().wood); scene.add(rod.group, rod.line, rod.float, rod.ring); }
  rod.group.visible = rod.line.visible = rod.float.visible = true;
  rod.ring.visible = false;
  cancelSkip();
  chopping.value = false;
  const first=feeding && !competition.value && !valley.caughtFish;
  const school=competition.value || first ? undefined : feedingSpecies(spot.float.x,spot.float.z);
  fishKind.value=first ? "Truita" : school ?? catchAt(spot.float.y,sky.night>.5,Math.random());
  fishing = startFishing(spot.float, spot.bank, feeding || !!competition.value || !!school);
  const size=specimen(fishKind.value,Math.random(),!!school);
  fishCm.value=size.cm;
  fishRecord.value=false;
  // Keep the introductory lesson and the timed contest at their original difficulty.
  fishing.distance=first || competition.value ? specimen(fishKind.value,.5,false).distance : size.distance;
  const view=school && !reduced && !calm.value
    ? poolView(player,spot.float,camera.aspect,camera.position)
    : rack && bankView(player,spot.float,camera.aspect);
  castView=view && {...view,angle:azimuth,tilt,zoom:camDistance,aspect:camera.aspect};
  fishHold = false;
  player.dir = Math.atan2(spot.float.x - player.x, spot.float.z - player.z);
  player.goal = null;
}
function stopFishing(message = "") {
  castView=null;
  fishing = null; fishHold = false; fishView.value = null;
  if (rod) rod.group.visible = rod.line.visible = rod.float.visible = rod.ring.visible = false;
  if (hooked) hooked.visible = false;
  if (character && !torch) character.holding.on = false;
  if (message) say(message);
}
// P (or LB): cast; while waiting, reel in; when it bites, strike; while fighting, hold to reel
function fishKey(down: boolean) {
  if (!down) { fishHold = false; return; }
  if (!fishing) { castLine(); return; }
  if (fishing.phase === "wait") { stopFishing("Recull la canya."); return; }
  // The press that hooks the trout also reels while held, including
  // on the touch pad, where there are no repeated keydown events.
  if (fishing.phase === "bite") { fishHold = strike(fishing); return; }
  if (fishing.phase === "fight") fishHold = true;
}
const floatAt = new THREE.Vector3(), hookAt = new THREE.Vector3();
function updateFishing(dt: number) {
  if (!fishing || !rod || !character) return;
  const before = fishing.phase;
  const result = fishing.phase === "landed" ? null : stepFishing(fishing, dt, fishHold);
  if (before === "wait" && fishing.phase === "bite") { rod.ring.visible = true; rod.ring.userData.t = 0; }
  if (result === "missed") { stopFishing("Ha picat, però has estirat tard. Torna a llançar la canya."); return; }
  if (result === "escaped") { stopFishing("El peix s’ha escapat."); return; }
  if (result === "snapped") { stopFishing("Has estirat massa fort i s’ha trencat el fil. Torna a llançar la canya."); return; }
  if (result === "caught") {
    // Trout are kept for cooking. The other catches are recorded and released.
    if(fishKind.value==="Truita")pantry.trout++;
    fishRecord.value=recordCatch(journal,fishKind.value,fishCm.value);
    const round=competition.value;
    if(round && performance.now()<round.end){
      const n=(round.counts.get(network.me())??0)+1;
      round.counts.set(network.me(),n);
      network.emit("fishCount",{id:round.id,from:network.me(),n});
    }
    valley.caughtFish = true;
    saveGame();
    hooked=landed.get(fishKind.value) ?? null;
    if (!hooked) {
      hooked = riverFish(fishKind.value);
      hooked.name = fishKind.value==="Truita" ? "Landed trout" : "Landed "+fishKind.value;
      landed.set(fishKind.value,hooked);
      scene.add(hooked);
    }
    hooked.scale.setScalar(1.46+fishCm.value*.004);
    hooked.visible = true;
    if (!reduced) splash(floatAt.x, fishing.bank.y, floatAt.z, 12, .48);
  }
  // the rod in your right hand, raised over the water
  character.holding.on = true;
  character.group.updateMatrixWorld(true);
  const hand = character.grip.getWorldPosition(new THREE.Vector3());
  const pullAngle = .55 + fishing.pull * .2;
  const lift = fishing.phase === "fight" ? pullAngle : fishing.phase === "landed"
    ? THREE.MathUtils.lerp(pullAngle, .94, reduced ? 1 : THREE.MathUtils.smoothstep(fishing.t,0,.52)) : .85;
  rod.group.rotation.set(0, character.group.rotation.y, 0);
  rod.group.rotateX(lift);
  rod.group.position.copy(hand).sub(new THREE.Vector3(0, 0.25, 0).applyEuler(rod.group.rotation));
  rod.group.updateMatrixWorld(true);
  const tip = rod.tip.getWorldPosition(new THREE.Vector3());
  if (fishing.phase === "landed") {
    fishing.t += dt;
    rod.float.visible = false;
    haulTrout(hooked!,tip,floatAt,hookAt,character.group.rotation.y,fishing.t,reduced);
    rod.setLine(tip,hookAt,1);
    // Keep the notification area clear of the line and the catch.
    if (fishView.value?.phase !== "landed") fishView.value = { phase: "landed", tension: 0, distance: 0 };
    if (fishing.t >= haulSeconds) stopFishing(fishKind.value==="Truita"?"Ja tens la truita a la motxilla. La pots fer a la brasa.":fishKind.value+" · Captura anotada i retornada al riu.");
    return;
  }
  floatPosition(fishing, floatAt);
  rod.float.position.copy(floatAt);
  rod.setLine(tip, floatAt, fishing.phase === "fight" ? 0.6 + fishing.tension * 0.4 : 0.1);
  // rings on the water where it bites
  if (rod.ring.visible) {
    rod.ring.userData.t += dt;
    const k = rod.ring.userData.t / 0.9;
    rod.ring.position.set(fishing.float.x, fishing.float.y + 0.01, fishing.float.z);
    rod.ring.scale.setScalar(0.1 + k * 0.6);
    (rod.ring.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.6 * (1 - k));
    if (k >= 1) rod.ring.visible = false;
  }
  const v = { phase: fishing.phase, tension: Math.round(fishing.tension * 100) / 100, distance: Math.round(fishing.distance * 100) / 100 };
  if (!fishView.value || fishView.value.phase !== v.phase || fishView.value.tension !== v.tension || fishView.value.distance !== v.distance) fishView.value = v;
}
function dropTorch(message: string) {
  if (character && !fishing) character.holding.on = false;
  if (!torch) return;
  siteLights.remove(torch.glow);
  siteLights.remove(torch.fire.light);
  scene.remove(torch.group, torch.fire.group);
  torch.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
  // The head and particle materials are unique to this torch. The stick
  // uses the shared wood material, which must survive a relight.
  torch.head.dispose();
  torch.fire.group.traverse(o => {
    if(o instanceof THREE.Mesh || o instanceof THREE.Points) {
      o.geometry.dispose();
      o.material.dispose();
    }
  });
  torch = null;
  if (message) say(message);
}
function updateTorch(dt: number) {
  if (!torch) return;
  const pouring = !!weather && (weather.rain > 0.5 || weather.storm);
  if (pouring && !inside.value) { dropTorch("La pluja t'ha apagat la torxa."); return; }
  torch.left -= dt;
  if (torch.left <= 0) { dropTorch("La torxa s'ha consumit."); return; }
  // held in your right hand, raised in front, leaning a little forward and out; hidden indoors and while you roll
  torch.group.visible = torch.fire.group.visible = !inside.value && !roll && !(airJump.spin > 0) && !cookAnim;
  if (character) {
    character.holding.on = true;
    character.group.updateMatrixWorld(true);
    const hand = character.grip.getWorldPosition(new THREE.Vector3());
    torch.group.rotation.set(0, character.group.rotation.y, 0);
    torch.group.rotateX(0.45);
    torch.group.rotateZ(-0.15);
    // held near the bottom of the stick, so the flame rises above your head
    torch.group.position.copy(hand).sub(new THREE.Vector3(0, 0.12, 0).applyEuler(torch.group.rotation));
  }
  torch.group.updateMatrixWorld();
  torch.fire.group.position.copy(torch.group.localToWorld(new THREE.Vector3(0, 0.99, 0)));
  const fade = Math.min(1, torch.left / 30); // the last half minute it dies down
  torch.fire.group.scale.setScalar(0.5 + 0.5 * fade);
  torch.fire.update(dt, time);
  torch.fire.light.intensity = 0;
  torch.glow.intensity = (11 + Math.sin(time * 9) * 1.6 + Math.sin(time * 23) * 0.9) * (0.35 + 0.65 * fade);
}
const cooking = ref(false);
// cooking: the character holds a long green stick over the flames, the food turns slowly and browns,
// and when it is done it flies into the backpack
type CookMat = { m: THREE.MeshStandardMaterial; from: THREE.Color; to: THREE.Color };
let cookAnim: { stick: THREE.Group; food: THREE.Object3D; mats: CookMat[]; t: number; fx: number; fz: number; chestnuts: number; trout: number } | null = null;
// The action prompt, the torch and the skewer all use the same visible
// flame. Legacy shelters have a different offset and no explicit range.
const flamePosition = new THREE.Vector3();
const nearestFlame = new THREE.Vector2();
function fireSpot() {
  const { x, z } = player;
  if (inside.value) return Math.hypot(x - HEARTH_FIRE.x, z - HEARTH_FIRE.z) < 3.2
    ? nearestFlame.set(HEARTH_FIRE.x, HEARTH_FIRE.z) : null;
  let best = Infinity;
  if (charcoalFire?.group.visible) {
    const d = (camp.hearth[0]-x)**2 + (camp.hearth[1]-z)**2;
    if (d < 2.48**2) { best = d; nearestFlame.set(...camp.hearth); }
  }
  for (const {group} of shelterFires) {
    const base = group.parent;
    const reach = group.userData.cookRange ?? 3;
    if (!reach || !group.visible || !base || !base.visible ||
        Math.abs(base.position.x-x) > 9 || Math.abs(base.position.z-z) > 9) continue;
    group.getWorldPosition(flamePosition);
    const d = (flamePosition.x-x)**2 + (flamePosition.z-z)**2;
    if (d < reach * reach && d < best &&
        homeAt(flamePosition.x, flamePosition.z, 0) === homeAt(x, z, 0)) {
      nearestFlame.set(flamePosition.x, flamePosition.z);
      best = d;
    }
  }
  return best === Infinity ? null : nearestFlame;
}
function startCookAnim(kind: "trout" | "chestnut", fx: number, fz: number) {
  if (!character || cookAnim) return;
  const stick = new THREE.Group();
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.022, 1.7, 6).translate(0, 0.85, 0), new THREE.MeshStandardMaterial({ color: "#7d6a45", roughness: 0.9 }));
  wood.castShadow = true;
  stick.add(wood);
  const food = new THREE.Group();
  if (kind === "trout") {
    const t = pickupMesh("trout");
    t.rotation.set(0, 0, Math.PI / 2); // skewered along its length
    t.scale.setScalar(0.8);
    food.add(t);
  } else {
    // three chestnuts threaded on the stick
    for (let k = 0; k < 3; k++) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(0.035, 12, 9).scale(1, 0.85, 1.1), new THREE.MeshStandardMaterial({ color: "#7a4424", roughness: 0.45 }));
      c.position.y = k * 0.08;
      food.add(c);
    }
  }
  food.position.y = 1.45;
  stick.add(food);
  const mats: CookMat[] = [];
  food.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    mesh.material = m;
    if (m.color) mats.push({ m, from: m.color.clone(), to: m.color.clone().multiplyScalar(0.42).lerp(new THREE.Color("#3a2414"), 0.35) });
  });
  scene.add(stick);
  cookAnim = { stick, food, mats, t: 0, fx, fz, chestnuts: pantry.chestnut, trout: pantry.trout };
}
function endCookAnim(cooked?: "grilledTrout" | "roastedChestnuts") {
  if (!cookAnim) return;
  if (cooked) {
    const p = cookAnim.food.getWorldPosition(new THREE.Vector3());
    const m = pickupMesh(cooked);
    m.position.copy(p);
    scene.add(m);
    pickups.push({ m, kind: "chestnut", x: p.x, z: p.z, flies: 0.001, y0: p.y });
  }
  scene.remove(cookAnim.stick);
  cookAnim.stick.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.geometry.dispose();
      if (!Array.isArray(o.material)) o.material.dispose();
    }
  });
  cooking.value = false;
  cookAnim = null;
  if (character && !fishing && !torch) character.holding.on = false;
}
function updateCooking(dt: number) {
  if (!cookAnim || !character) return;
  const a = cookAnim;
  // A paused game cannot finish cooking. Stepping away or losing the
  // flame cancels this batch while its ingredients are still in the bag.
  const flame = fireSpot();
  if (fainting || ride || surf || mount || !flame || Math.hypot(a.fx-flame.x,a.fz-flame.y) > .05) {
    endCookAnim();
    return;
  }
  a.t += dt;
  // face the fire and hold the stick out over it
  const want = Math.atan2(a.fx - player.x, a.fz - player.z);
  if (!player.goal && Math.hypot(a.fx - player.x, a.fz - player.z) > 0.5) player.dir += Math.atan2(Math.sin(want - player.dir), Math.cos(want - player.dir)) * Math.min(1, dt * 6);
  character.holding.on = true;
  character.group.updateMatrixWorld(true);
  const hand = character.grip.getWorldPosition(new THREE.Vector3());
  const reach = Math.hypot(a.fx - hand.x, a.fz - hand.z);
  // tilt so that the tip comes down over the flames (about 40 cm above the ground there)
  const drop = hand.y - ((inside.value ? INTERIOR.y : surfaceHeight(a.fx,a.fz)) + .54);
  const target = new THREE.Vector3(a.fx - hand.x, -drop, a.fz - hand.z);
  target.y += .028*Math.sin(a.t*2.1);
  a.stick.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),target.normalize());
  a.stick.position.copy(hand).addScaledVector(target,-.2);
  a.stick.scale.y = Math.min(1.43,Math.max(.79,(Math.hypot(reach,drop)+.2)/1.52));
  // the food turns on the stick and browns over the three seconds
  a.food.rotation.y += dt * 2.4;
  const k = Math.min(1, a.t / 3);
  for (const c of a.mats) c.m.color.copy(c.from).lerp(c.to, k);
  if (a.t >= 3) finishCooking(a.chestnuts, a.trout);
}
function fireNearby() { return fireSpot() !== null; }
function cook() {
  if (!character || sleeping.value || fainting || surf || roll || mount || fishing || cooking.value || (pantry.chestnut <= 0 && pantry.trout <= 0)) return;
  const fire = fireSpot();
  if (!fire) return;
  cooking.value = true;
  startCookAnim(pantry.trout > 0 ? "trout" : "chestnut", fire.x, fire.y);
  const chestnuts = pantry.chestnut, trout = pantry.trout;
  const both = chestnuts > 0 && trout > 0;
  say(both ? "Les castanyes es torren i les truites es fan a la brasa…" : pantry.trout > 0 ? "Les truites es fan a la brasa…" : "Les castanyes es torren al foc…");
}
function finishCooking(chestnuts: number, trout: number) {
  const n = Math.min(chestnuts, pantry.chestnut), t = Math.min(trout, pantry.trout);
  pantry.roastedChestnuts += n; pantry.chestnut -= n;
  pantry.grilledTrout += t; pantry.trout -= t;
  endCookAnim(t > 0 ? "grilledTrout" : n > 0 ? "roastedChestnuts" : undefined);
  if (!n && !t) return;
  const parts = [n ? (n === 1 ? "una castanya torrada" : `${n} castanyes torrades`) : "", t ? (t === 1 ? "una truita a la brasa" : `${t} truites a la brasa`) : ""].filter(Boolean);
  const txt = parts.join(" i ");
  say(txt.charAt(0).toUpperCase() + txt.slice(1) + ".");
  saveGame();
}
const cookShortcut = computed(() => !honeyReady.value && !waterAction.value && nearbyCrop.value!=="ripe" && !atDoor.value && !canFeed.value && !canPick.value && !canFind.value && !canStation.value && !canRace.value);
const cookLabel = computed(() => pantry.chestnut > 0 && pantry.trout > 0
  ? "Cuina al foc" : pantry.trout > 0 ? "Fes les truites a la brasa" : "Torra les castanyes");
function eat() {
  if (full.value) { say("Ja tens tota la salut i l’energia. Guarda el menjar per a més tard."); return; }
  const k = chooseMeal(pantry, bodyEnergy.value, health.value);
  if (!k) { say("No et queda menjar. Busca fruits del bosc o pesca al riu."); return; }
  eatOne(k);
}
function eatOne(k: Dish) {
  if (sleeping.value || fainting || cooking.value || pantry[k] <= 0 || full.value) return;
  const gain = serving(k, bodyEnergy.value, health.value);
  if (!gain.energy && !gain.health) return;
  pantry[k]--;
  bodyEnergy.value += gain.energy;
  health.value += gain.health;
  const parts = [gain.energy && `energia +${gain.energy < .1 ? "<0,1" : Number(gain.energy.toFixed(1)).toLocaleString("ca")}`, gain.health && `salut +${gain.health}`].filter(Boolean);
  say(`${FOOD_NAME[k][0]} · ${parts.join(" · ")}`);
  saveGame();
}
function nearestBed() {
  let nearest: Site | null = null, best = 2.3 ** 2;
  for (const st of workArea(player.x,player.z,siteTick.value)) {
    if (st.bp !== "bed" || !siteDone(st)) continue;
    const d = (player.x - st.x) ** 2 + (player.z - st.z) ** 2;
    if (d >= best || homeAt(st.x, st.z, 0) !== homeAt(player.x, player.z, 0)) continue;
    nearest = st;
    best = d;
  }
  return nearest;
}
function bedNearby(): boolean {
  if (inside.value) return Math.hypot(player.x - INTERIOR_BED.x, player.z - INTERIOR_BED.z) < 2.8;
  return camp.indoors(player.x,player.z) || chestnut.inside(player.x,player.z) || !!atShelter(player.x,player.z) || shelterInReach(player.x,player.z,2.5)
    || !!nearestBed();
}
// where you lie down: on the mattress, head on the pillow (null in a shelter: there you sleep on the ground)
type BedSpot = { x: number; z: number; y: number; dir: number; hx: number; hz: number };
let sleepAt: BedSpot | null = null;
let lieDir: number | null = null;
function freeLyingDir(): number {
  for (let k = 0; k < 12; k++) {
    const d = player.dir + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 6);
    // lying on its side, the head is on the character's left: (-cos d, sin d)
    const hx = -Math.cos(d), hz = Math.sin(d);
    const clear = [0.35, 0.75, 1.15].every((t) => {
      const px = player.x + hx * t, pz = player.z + hz * t;
      const [rx, rz] = resolveCollision(px, pz);
      const inRoom = !inside.value || (Math.abs(px - INTERIOR.x) < INTERIOR.wide / 2 - 0.4 && Math.abs(pz - INTERIOR.z) < INTERIOR.backdrop / 2 - 0.4);
      return inRoom && Math.hypot(rx - px, rz - pz) < 0.05;
    });
    if (clear) return d;
  }
  return player.dir;
}
function bedSpot(): BedSpot | null {
  // centre of the bed, height of the top of the mattress and the direction of the pillow
  let cx: number, cz: number, y: number, hx: number, hz: number;
  if (inside.value) {
    cx = INTERIOR_BED.x; cz = INTERIOR_BED.z; y = INTERIOR.y + BED_TOP; hx = 0; hz = -1;
  } else {
    const st = nearestBed();
    if (!st) return null;
    cx = st.x; cz = st.z; y = (st.s?.group.position.y ?? heightAt(st.x, st.z)) + BED_TOP;
    hx = -Math.sin(st.rot); hz = -Math.cos(st.rot);
  }
  // lying on its side, the character's head is on its left: turn it so the head points at the pillow,
  // and place it so its body sits on the middle of the mattress
  return { x: cx - hx * 0.36, z: cz - hz * 0.36, y, dir: Math.atan2(hz, -hx), hx, hz };
}
// two in one bed: each one is a ball of fur, in a row along the mattress. Whoever has the lower id takes the pillow end,
// so both players work out the same places without talking about it.
let bedKey = ""; // the bed I'm asleep in: friends asleep in the same one are next to me
let wakeAt = 0, sleepTillDawn = false;
let camBeforeBed: [number, number, number] | null = null;
const bedKeyOf = (b: BedSpot) => (inside.value ? `in:${inside.value.id}` : `out:${Math.round(b.x + b.hx * 0.36)}:${Math.round(b.z + b.hz * 0.36)}`);
function bedMate() {
  if (!bedKey) return null;
  const tNow = performance.now();
  for (const a of network.friends.value.values()) if (a.state?.bed === bedKey && friendPresent(a, tNow)) return a;
  return null;
}
function bedPlace(): { x: number; z: number; dir: number } | null {
  if (!sleepAt) return null;
  const mate = bedMate();
  if (!mate) {
    if (together.value) { together.value = false; character!.nest.on = false; }
    return sleepAt;
  }
  const slot = network.me() < mate.id ? 1 : -1; // 1: pillow end
  if (!together.value) {
    together.value = true;
    // the camera comes round to the front of the bed, to see the two of you; it goes back when you wake up
    camBeforeBed = [azimuth, tilt, camDistance];
    azimuth = Math.atan2(-sleepAt.hz, sleepAt.hx) + Math.PI; tilt = 0.22; camDistance = 5.2;
    wakeAt = Math.max(wakeAt, performance.now() + 7000); // long enough to see it
    say(sleepTillDawn ? "Dormiu junts fins que es fa de dia." : "Dormiu junts una estona.");
  }
  character!.nest.on = true; character!.nest.side = -slot; character!.nest.phase = slot > 0 ? Math.PI : 0;
  const cx = sleepAt.x + sleepAt.hx * 0.08, cz = sleepAt.z + sleepAt.hz * 0.08;
  return { x: cx + sleepAt.hx * 0.6 * slot, z: cz + sleepAt.hz * 0.6 * slot, dir: Math.atan2(-sleepAt.hz, sleepAt.hx) + Math.PI };
}
function canSkipNight() {
  return gameHour !== null && night.span > .5 && (gameHour >= night.from - .5 || gameHour < night.to);
}
function sleep() {
  if (!canSleep.value || sleeping.value || cooking.value || fainting || !player.grounded || !bedNearby()) return;
  releaseKeys();
  sleeping.value = true;
  player.goal = null;
  sleepAt = bedSpot();
  bedKey = sleepAt ? bedKeyOf(sleepAt) : "";
  // asleep after dark (from half an hour before the last light): you wake up at dawn, the night is skipped
  sleepTillDawn = canSkipNight();
  say(sleepTillDawn ? "Dorms fins que es fa de dia." : "Dorms una estona.");
  wakeAt = performance.now() + 5000;
}
function wakeUp() {
  const slot = together.value && character!.nest.side < 0 ? 1 : together.value ? -1 : 0;
  bodyEnergy.value = health.value = 100;
  dazedUntil.value = 0;
  sleeping.value = false;
  together.value = false;
  if (camBeforeBed) { [azimuth, tilt, camDistance] = camBeforeBed; camBeforeBed = null; }
  character!.nest.on = false;
  bedKey = "";
  if (sleepTillDawn && canSkipNight()) {
    advanceToDawn();
    if (network.owner() !== null) network.emit("dawn", {from: network.me()});
  }
  // you get up beside the bed (two of you: one towards each end)
  if (sleepAt) {
    const {x,z,hx,hz,y} = sleepAt;
    const room = !inside.value && homeAt(x, z, 0);
    for (const side of [1,-1]) {
      const px = x + hz * 1.1 * side + hx * .6 * slot;
      const pz = z - hx * 1.1 * side + hz * .6 * slot;
      if (room && homeAt(px, pz, .64) !== room) continue;
      player.x = px; player.z = pz;
      player.y = room ? rollGround(px,pz) : y - .6;
      break;
    }
    sleepAt = null;
  }
  say("Has descansat. Salut i energia al màxim.");
  saveGame();
}
function leaveHouse() {
  const l = inside.value;
  if (!l) return;
  inside.value = null;
  const [px, pz] = doorOf(l);
  player.x = px; player.z = pz + 1.2; player.y = heightAt(player.x, player.z); player.dir = 0; azimuth = 0;
  camera.position.set(player.x, player.y + 4, player.z + 8);
  lastSafe = "";
}
let lastLightNotice = -10;
let gamepads: ReturnType<typeof gamepadInput> | undefined;
const padBefore: boolean[] = [];
let prev = performance.now();
let time = 0;
let windLevel = 0, rumbleLevel = 0;
const speedLines = ref(0);
let reduced = false;

const PLAYER_SCALE = 0.68; // the character is about 1.75 m tall
function loop(now: number, manual = false) {
  if (!manual) raf = requestAnimationFrame((t) => loop(t)); // a manual step (dev only) must not start another loop
  if (contextLost || loading.value || (storyOpen.value && !together.value)) { prev = now; return; }
  if (sawOpen.value) {
    workshop.value?.advance(now);
    const input=gamepads?.read(now);
    if(input) {
      const pressed=(i:number)=>input.buttons[i]?.pressed && !padBefore[i];
      if (pressed(1)) workshop.value?.control("escape");
      else if (pressed(2)) workshop.value?.control("e");
      else if (pressed(14)) workshop.value?.control("arrowleft");
      else if (pressed(15)) workshop.value?.control("arrowright");
      for(let i=0;i<input.buttons.length;i++) padBefore[i]=input.buttons[i]!.pressed;
    }
    // Local play can keep the last valley frame. A room must still tick.
    if (network.state.value!=="inside") { prev=now; return; }
  }
  advanceDoor(Math.max(0,Math.min(.066,(now-prev)/1000)));
  // only one place is drawn: the valley outside or the interior of the house (with its fire, which casts shadows)
  if (world && house && hearth) {
    const inn = !!inside.value;
    if (world.group.visible === inn) world.group.visible = !inn;
    if (house.group.visible !== inn) house.group.visible = hearth.group.visible = inn;
    // the near trees, rocks and grass live outside the valley group: hide them too while inside
    for (const o of [realForest?.group, realRocks?.group, grass?.mesh, forestFloor?.group]) {
      if (!o) continue;
      if (inn && o.visible) { o.visible = false; o.userData.hiddenInside = true; }
      else if (!inn && o.userData.hiddenInside) { o.visible = true; o.userData.hiddenInside = false; }
    }
  }
  // Finishing a load can reset prev after the browser has already sampled
  // this frame's timestamp. The next frame is queued. Never simulate backwards.
  if (now <= prev) return;
  const elapsed = (now - prev) / 1000;
  const dt = Math.min(0.066, elapsed);
  if (!manual && !loading.value && graphics.value === "auto") governor?.frame(now, now - prev);
  // eases that were "so much per frame" at 60 frames per second, whatever the real frame rate
  const perFrame = (k: number) => 1 - Math.pow(1 - k, dt * 60);
  prev = now;
  time += dt;
  if (Math.floor(time) !== Math.floor(time - dt)) tNow.value = Date.now();

  // Remember the last support before any launch, including a rolling
  // crest, surf ramp or rebound. A mid-air spin must not reset it.
  if (player.grounded) takeoffY = player.y;

  // gamepad (Gamepad API)
  let gx = stick.x, gz = stick.y, padRun = false, padMoving = false;
  const pad = gamepads?.read(now);
  if (pad && (dialogOpen.value || editor.value || storyOpen.value)) {
    // Consume edges in the panel. Holding A while closing it must not jump.
    padBefore.length = pad.buttons.length;
    for (let i = 0; i < pad.buttons.length; i++) padBefore[i] = pad.buttons[i]!.pressed;
  } else if (pad && !sleeping.value && !fainting) {
    const zone = (v: number) => (Math.abs(v) < 0.15 ? 0 : v);
    const ax = zone(pad.axes[0] ?? 0), ay = zone(pad.axes[1] ?? 0);
    if (ax || ay) { gx = ax; gz = ay; padMoving = true; }
    if (zone(pad.axes[2] ?? 0) || zone(pad.axes[3] ?? 0)) takeCamera();
    azimuth -= zone(pad.axes[2] ?? 0) * dt * 2.6;
    tilt = Math.min(1.2, Math.max(-0.9, tilt + zone(pad.axes[3] ?? 0) * dt * 1.4));
    const b = (i: number) => !!pad.buttons[i]?.pressed;
    const picking = choosingStation.value;
    if (picking) {
      // the station list: up and down on the d-pad or the stick, A to get on, B to stay
      const n = stationChoices.value.length, ay = pad.axes[1] ?? 0;
      if ((b(12) && !padBefore[12]) || (ay < -0.6 && !padStickBefore)) stationPick.value = (stationPick.value + n - 1) % n;
      if ((b(13) && !padBefore[13]) || (ay > 0.6 && !padStickBefore)) stationPick.value = (stationPick.value + 1) % n;
      padStickBefore = Math.abs(ay) > 0.6;
      if (b(0) && !padBefore[0]) pickStation(stationChoices.value[stationPick.value]!);
      if (b(1) && !padBefore[1]) choosingStation.value = false;
    } else {
      if (b(0) && !padBefore[0]) jumpRequested = true; // A: jump
      padRun = b(1); // B: run
      if (b(2) && !padBefore[2]) { if (atDoor.value && !placing.value && !siteNear.value) useDoor(); else if (signalLabels[signalPrompt.value]) useSignal(); else if (millNear.value) viewOven(); else if (canOven.value) useOven(); else if (canLift.value) useWinch(); else if (canMix.value) mixSorbet(); else if (canSaw.value) startSaw(); else if (canFlight.value) startFlight(); else if (nearbyCrop.value==="ripe") harvestBed(); else if (honeyReady.value) collectHoney(); else if (waterAction.value) useWater(); else if (canFeed.value) feedAnimal(); else if (mount || canMount.value) mountOrDismount(); else cull(); } // X: pick up
      if (b(6) !== !!padBefore[6]) focusOn(b(6)); // ZL held: focus (face ahead, step back and sideways)
      if (b(10) && !padBefore[10]) player.crouching = !player.crouching; // L3: crouch
      lightOn = b(7) || keys.has("__g") ? true : (padBefore[7] && !b(7) ? false : lightOn);
      if (b(3) && !padBefore[3]) {
        if (canSkip.value) skipStart();
        else if (skipCount.value===null) throwStone();
      }
      if (!b(3) && padBefore[3]) skipRelease();
      // RB: by a fire, light a torch; anywhere else, hold it to roll as a ball
      if (b(5) && !padBefore[5]) { if (!torch && fireNearby()) lightTorch(); else startRoll(); }
      if (!b(5) && padBefore[5] && roll) stopRoll();
      if (b(4) !== !!padBefore[4]) fishKey(b(4)); // LB: fish (press to cast and strike, hold to reel)
    }
    padBefore.length = pad.buttons.length;
    for (let i = 0; i < pad.buttons.length; i++) padBefore[i] = pad.buttons[i]!.pressed;
  } else if (!pad && padBefore.length) {
    if (padBefore[3]) cancelSkip();
    if (padBefore[4]) fishKey(false);
    if (padBefore[5] && roll) stopRoll();
    if (padBefore[6]) focusOn(false);
    if (padBefore[7] && !keys.has("__g")) lightOn = false;
    padBefore.length = 0;
    padStickBefore = false;
  }

  // choosing a station or getting on the train: the little one doesn't move on its own
  if (doorTransition || ride || choosingStation.value || sleeping.value || fainting) { keys.clear(); jumpRequested = false; jump.clear(); player.goal = null; gx = 0; gz = 0; airJump.spin = 0; airJump.used = false; }
  // character movement
  if (!pad) player.crouching = keys.has("c");
  if (!runAvailable.value || surf || roll || ride || sleeping.value || fainting) runToggle.value = false;
  player.running = !surf && !roll && !ride && !sleeping.value && !fainting && !player.crouching && !dazed.value &&
    wantsRun(keys.has("shift"), padRun, runToggle.value, calm.value ? 100 : bodyEnergy.value);
  runActive.value = player.running;
  // in the water on foot: where you can't touch the bottom you swim; at the edge you wade
  let wSurf = !surf && !roll && !mount && !inside.value ? waterSurfaceAt(player.x, player.z) : null;
  const wDepth = wSurf === null ? 0 : wSurf - surfaceHeight(player.x, player.z);
  let swimming = wSurf !== null && wDepth > 0.9 && player.y < wSurf + 0.3;
  let wading = wSurf !== null && !swimming && wDepth > 0.15 && player.y < wSurf + 0.3;
  const base = fainting || sleeping.value || surf || roll || ride ? 0
    : swimming ? (player.running ? 4 : 2.3)
    : mount ? (mount.a.species === "roeDeer" ? (player.running ? 13.8 : 8.6) : (player.running ? 11.6 : 7.6))
    : dazed.value ? 1.6 : player.crouching ? 1.45 : player.running ? RUN_SPEED : WALK_SPEED;
  const targetSpeed = Math.min(inside.value ? 4.5 : Infinity, base) * (placing.value ? .55 : 1) * (wading ? .55 : 1);
  let mx = 0, mz = 0;
  const followingThumb = stick.id !== null && !!(stick.x || stick.y) && !padMoving &&
    !!targetSpeed && !editor.value && !placing.value && !focusing() && !fishing && !doorTransition &&
    !choosingStation.value && !dialogOpen.value && !inside.value;
  if (!followingThumb) touchView.reset();
  if (!editor.value && targetSpeed) {
    const f = (keys.has("arrowup") || keys.has("w") ? 1 : 0) - (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - gz;
    const s = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + gx;
    if (f || s) {
      const heading = followingThumb ? touchView.reference(azimuth) : azimuth;
      mx = -Math.sin(heading) * f + Math.cos(heading) * s;
      mz = -Math.cos(heading) * f - Math.sin(heading) * s;
      player.goal = null;
    } else if (player.goal) {
      const dx = player.goal[0] - player.x, dz = player.goal[1] - player.z;
      const d = Math.hypot(dx, dz);
      // if something is in the way and you stop getting closer, it gives up instead of walking forever
      if (d < goalCheck.best - 0.25) { goalCheck.best = d; goalCheck.t = time; }
      if (d < 0.3 || time - goalCheck.t > 1.2) player.goal = null;
      else { mx = dx / d; mz = dz / d; }
    } else goalCheck.best = Infinity;
  }
  const strideDt = strideTime(elapsed, !!targetSpeed && player.grounded && !mount && !swimming && !wading &&
    !inside.value && !placing.value && !climbHeld && !keys.has("y") && !jumpRequested && !player.goal &&
    stepVelocity.x * mx + stepVelocity.z * mz > 0);
  travelSpeed = !targetSpeed || (!stepVelocity.x && !stepVelocity.z)
    ? targetSpeed : pace(travelSpeed, targetSpeed, strideDt);
  const vel = travelSpeed * strideDt;
  const headingBeforeStep = player.dir;
  // Do not bank walking input while the board, train or roll owns movement.
  steerStep(stepVelocity,vel ? mx : 0,vel ? mz : 0,strideDt,!vel || (!!placing.value && !mx && !mz));
  if (focusing()) {
    // focused: the body keeps facing ahead and steps in any direction without turning
    if (focusSwing > 0) focusSwing -= dt;
    else focusFace = azimuth - Math.PI; // then it faces wherever you turn the view
    let turn = focusFace - player.dir;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    player.dir += reduced ? turn : Math.max(-9 * dt, Math.min(9 * dt, turn));
  } else if (mx || mz) {
    player.dir = turnTowards(player.dir,mx,mz,dt,reduced);
  }
  mx = stepVelocity.x; mz = stepVelocity.z;
  // the first time you walk down a steep slope, it tells you how to roll down it as a ball
  if (!rollHinted && (mx || mz) && player.grounded && !surf && !roll && !mount && !inside.value && !swimming) {
    // Facing lags behind a turn. Check the actual direction of travel
    // so an uphill approach does not trigger a downhill prompt.
    if (rollingSlope(player.x,player.z,Math.atan2(mx,mz),surfaceHeight)) {
      rollHinted = true;
      say(touch.value ? "Baixada! Prem «Bola» mentre camines per lliscar. Un altre cop, per aixecar-te." : "Baixada! Prem C mentre camines per fer la bola i lliscar (amb comandament, mantén RB). C un altre cop per aixecar-te.");
    }
  }
  if (focusing() && (mx || mz)) {
    // stepping back or sideways is slower than walking ahead
    const ahead = mx * Math.sin(player.dir) + mz * Math.cos(player.dir), m = Math.hypot(mx, mz);
    if (ahead < m * 0.7) { mx *= 0.62; mz *= 0.62; }
  }
  const walkX=player.x, walkZ=player.z;
  const walking = (mx !== 0 || mz !== 0) && vel > 0;
  const onFoot = !inside.value && !surf && !mount && !ride && !roll && !sleeping.value && !swimming && !fainting && !editor.value;
  const approach = walking ? Math.atan2(mx,mz) : player.dir;
  canClimb.value = !!(onFoot && player.grounded && surfaceHeight(player.x + .7*Math.sin(approach), player.z + .7*Math.cos(approach)) > player.y + .78);
  const gripping = onFoot && player.grounded && (keys.has("y") || climbHeld);
  if (walking) {
    const n = Math.max(1, Math.hypot(mx, mz));
    if (inside.value) {
      // inside the house: between the walls; if you go out through the door, you're back outside
      const vI = vel;
      const nx = Math.max(INTERIOR.x - INTERIOR.wide / 2 + ROOM_EDGE, Math.min(INTERIOR.x + INTERIOR.wide / 2 - ROOM_EDGE, player.x + (mx / n) * vI));
      const nzFree = player.z + (mz / n) * vI;
      const atDoor = INTERIOR.z + INTERIOR.backdrop / 2 - nzFree;
      if (atDoor < 0.6 && Math.abs(nx - INTERIOR.x) < 1.1) crossDoor(null);
      else if (atDoor < 2 && mz > 0 && Math.abs(nx - INTERIOR.x) < 2) {
        // if you head towards the door, it takes you there: no need to aim to the millimetre
        player.x += (INTERIOR.x - player.x) * Math.min(1, dt * 4);
        player.z = Math.min(INTERIOR.z + INTERIOR.backdrop / 2 - 0.45, nzFree);
        if (atDoor < 0.9) crossDoor(null);
      }
      else [player.x, player.z] = outOfFurniture(nx, Math.max(INTERIOR.z - INTERIOR.backdrop / 2 + ROOM_EDGE, Math.min(INTERIOR.z + INTERIOR.backdrop / 2 - 0.45, nzFree)));
    } else {
      const nx = Math.max(-WORLD.W / 2 + 10, Math.min(WORLD.W / 2 - 10, player.x + (mx / n) * vel));
      const nz = Math.max(-WORLD.D / 2 + 10, Math.min(WORLD.D / 2 - 10, player.z + (mz / n) * vel));
      if (gripping && !traversable(player.x,player.z,nx,nz,player.y,surfaceHeight)) {
        const step = climbStep(player.x,player.z,nx,nz,dt,calm.value ? Infinity : bodyEnergy.value,surfaceHeight);
        if (step) {
          const [rx,rz] = resolveCollision(step.x,step.z);
          if (Math.hypot(rx-step.x,rz-step.z) < .001) {
            player.x = step.x; player.z = step.z;
            if (!calm.value) bodyEnergy.value = Math.max(0, bodyEnergy.value-step.cost);
          }
        }
      } else if (strideDt > dt) {
        // Keep every collision query inside the ordinary sprint budget.
        // Stop at the lip of a drop, even if a long frame has time left.
        const steps = Math.ceil(vel / .32);
        for (let i = 0; i < steps; i++) {
          const {x, z} = player;
          [player.x, player.z] = moveOutside(x + (nx - walkX) / steps, z + (nz - walkZ) / steps, true);
          if ((player.x === x && player.z === z) ||
              losesSupport(player.y - rollGround(player.x, player.z), player.x - walkX, player.z - walkZ)) break;
        }
      } else [player.x, player.z] = moveOutside(nx, nz, true);
    }
  }
  if (mount && player.grounded) {
    [player.x,player.z,player.dir] = steerMount(walkX,walkZ,player.x,player.z,headingBeforeStep,player.dir,player.y,surfaceHeight,mount.a.species==="boar");
  }
  if (!calm.value && !sleeping.value && !fainting && !editor.value && !ride && !mount && !surf && !roll) {
    bodyEnergy.value = stamina(bodyEnergy.value, strideDt, walking || !player.grounded, walking && player.running,
      chopping.value && !!nearestTree, swimming);
  }
  if(restingSeat.value){
    if(walking || jumpRequested || !player.grounded || sleeping.value || mount || placing.value || choosingFurniture.value || benefit.value!==restingSeat.value || fainting || editor.value || !sites.includes(restingSeat.value))restingSeat.value=null;
    else if(bodyEnergy.value<100)bodyEnergy.value=Math.min(100,bodyEnergy.value+dt*6);
  }
  // jump and gravity
  if (surf) {
    const f = (keys.has("arrowup") || keys.has("w") ? 1 : 0) - (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - gz;
    const r = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + gx;
    updateSurf(dt, Math.max(-1, Math.min(1, f)), Math.max(-1, Math.min(1, r)));
    player.crouching = !!surf; // surfer's stance
  }
  if (roll) {
    const f = (keys.has("arrowup") || keys.has("w") ? 1 : 0) - (keys.has("arrowdown") || keys.has("s") ? 1 : 0) - gz;
    const r = (keys.has("arrowright") || keys.has("d") ? 1 : 0) - (keys.has("arrowleft") || keys.has("a") ? 1 : 0) + gx;
    updateRoll(dt, Math.max(-1, Math.min(1, f)), Math.max(-1, Math.min(1, r)));
    // Resolve entry after moving, before sampling buoyancy or awarding a
    // dive. Releasing C or holding a gamepad trigger cannot add a second hop.
    if (roll && rollingInWater()) {
      wSurf = waterSurfaceAt(player.x, player.z)!;
      const skip = skimWater(roll.vx, roll.vz, player.vy);
      if (roll.vx || roll.vz) player.dir = Math.atan2(roll.vx, roll.vz);
      roll = null;
      rolling.value = chargeHeld = jumpRequested = false;
      jump.clear();
      airJump.used = true;
      airJump.vx = skip?.vx ?? 0;
      airJump.vz = skip?.vz ?? 0;
      player.y = takeoffY = airPeak = wSurf - .18;
      player.grounded = false;
      player.vy = skip?.vy ?? -1.5;
      splash(player.x, wSurf, player.z, skip ? 48 : 25, skip ? 1.65 : 1);
      ring(player.x, wSurf, player.z);
      nextRing = time + .42;
      waterWas = "swim";
    }
  }
  // lying on the floor of a shelter: the body stretches out sideways from where you
  // stood, so it turns to the side where it fits instead of lying through a table or a wall
  const onFloor = sleeping.value && !sleepAt && !mount && !fainting;
  if (onFloor && lieDir === null) lieDir = freeLyingDir();
  else if (!onFloor) lieDir = null;
  if (lieDir !== null) player.dir = lieDir;
  // asleep in a bed: on the mattress, not on the floor
  if (sleeping.value && performance.now() >= wakeAt) wakeUp();
  if (sleeping.value && sleepAt) { const at = bedPlace()!; player.x = at.x; player.z = at.z; player.dir = at.dir; player.y = sleepAt.y; player.vy = 0; }
  // swimming, you float with your back and head out of the water
  // Check again after motion. An old depth can float the player over dry land.
  if (wSurf !== null) {
    wSurf = waterSurfaceAt(player.x, player.z);
    const depth = wSurf === null ? 0 : wSurf - surfaceHeight(player.x, player.z);
    swimming = wSurf !== null && depth > .9 && player.y < wSurf + .3;
    wading = wSurf !== null && !swimming && depth > .15 && player.y < wSurf + .3;
  }
  // you can't jump out of deep water: only a hop where the bank is right in front of you
  const bankAhead = swimming && heightAt(player.x + Math.sin(player.dir) * 1.3, player.z + Math.cos(player.dir) * 1.3) > wSurf! - 0.6;
  const canJump = !crash && !(gripping && canClimb.value) && !sleeping.value && !fainting && !editor.value && !ride && !choosingStation.value && (!swimming || bankAhead);
  airPeak = player.grounded ? player.y : Math.max(airPeak, player.y);
  updateWater(dt, wSurf, swimming, wading, walking);
  const impulse = jump.step(dt, jumpRequested, player.grounded, canJump, !airJump.used && !mount && !inside.value);
  jumpRequested = false;
  if (impulse === "launch") {
    if (player.grounded) takeoffY = player.y;
    airJump.vx = airJump.vz = 0;
    takeOff(player, roll?.groundVy);
    airJump.used = false;
    if (!calm.value) bodyEnergy.value = Math.max(0, bodyEnergy.value - .32);
  } else if (impulse === "spin") {
    airJump.used = true;
    airJump.spin = 0.0001;
    if (roll) {
      const speed = Math.hypot(roll.vx, roll.vz);
      const boost = Math.max(0, Math.min(2, 12 - speed)) / (speed || 1);
      roll.vx *= 1 + boost; roll.vz *= 1 + boost;
    }
    player.vy = spinSpeed(player.vy);
    if (!calm.value) bodyEnergy.value = Math.max(0, bodyEnergy.value - .5);
  }
  // Carry dismount or water-skip momentum until the first contact with shore.
  if (airJump.vx || airJump.vz) {
    const nx = Math.max(-WORLD.W / 2 + 10, Math.min(WORLD.W / 2 - 10, player.x + airJump.vx * dt));
    const nz = Math.max(-WORLD.D / 2 + 10, Math.min(WORLD.D / 2 - 10, player.z + airJump.vz * dt));
    const before = [player.x, player.z];
    [player.x, player.z] = moveOutside(nx, nz);
    if (Math.abs(player.x - before[0]!) < Math.abs(nx - before[0]!) * 0.5 && Math.abs(player.z - before[1]!) < Math.abs(nz - before[1]!) * 0.5) { airJump.vx = 0; airJump.vz = 0; } // hit something
    const drag = player.grounded ? Math.max(0, 1 - 7 * dt) : 1 - 0.15 * dt;
    airJump.vx *= drag; airJump.vz *= drag;
    if (Math.hypot(airJump.vx, airJump.vz) < 0.2) { airJump.vx = 0; airJump.vz = 0; }
  }
  const ground = sleeping.value && sleepAt ? sleepAt.y : surf ? surf.y + 0.14 + surfDeck : inside.value ? INTERIOR.y : swimming ? wSurf! - 0.62 : Math.max(surfaceHeight(player.x, player.z), floorAt(player.x, player.z));
  if (player.grounded && !inside.value && !surf && !roll && !ride && !swimming &&
      !sleeping.value && !fainting && !editor.value &&
      losesSupport(player.y-ground,player.x-walkX,player.z-walkZ)) {
    // Walking off a ledge must enter the same gravity and landing path as
    // jumping. The grace period for jumping at the lip still applies.
    takeoffY=player.y;
    player.grounded=false;
    player.vy=0;
    airJump.used=false;
  }
  const airborne = !player.grounded;
  if (!player.grounded) {
    player.y += (player.vy - 16 * dt) * dt;
    player.vy -= 32 * dt;
    // Leave room under the projecting rock for the antenna, including
    // when a second jump is triggered inside the recess.
    const cave = !inside.value && atShelter(player.x,player.z);
    if (cave && player.y > cave.floor + (mount ? .3 : 1.49)) {
      player.y = Math.max(ground, cave.floor + (mount ? .3 : 1.49));
      player.vy = Math.min(0,player.vy);
    }
    if (Math.abs(player.x-camp.x)<9 && Math.abs(player.z-camp.z)<9) {
      const ceiling=camp.headroom(player.x,player.z);
      if (player.y+1.98>ceiling) {
        player.y=Math.max(ground,ceiling-1.98);
        player.vy=Math.min(0,player.vy);
      }
    }
    if (player.y <= ground) {
      const damage = landingDamage(player.vy, takeoffY - ground);
      airJump.vx = airJump.vz = 0;
      player.y = ground; player.vy = 0; player.grounded = true; airJump.spin = 0;
      if (damage && !surf && !swimming && !ride && !inside.value && !editor.value && !loading.value) {
        const lost = takeHit(damage);
        if (lost) {
          if (roll) { roll.vx *= .45; roll.vz *= .45; roll.groundVy = 0; }
          say("Caiguda forta · Salut −"+lost);
        }
      }
    }
  } else player.y = ground;
  // Emit only after resolving the jump. Previously deposited foam keeps
  // drifting on the river while the rider is in the air or dismounting.
  if (board) {
    if (surf && player.grounded && !surfDeck && surf.v > .5) board.contact(time, surf.v, sky.night);
    else board.wake.drift(time);
  }
  crouchKey = Math.max(0, crouchKey - dt);
  if (character) {
    if (mount) {
      // One physical root, including jumps, bridges and raised decks. The
      // rider follows the animated saddle instead of a fixed world offset.
      const move = Math.hypot(mount.x-player.x,mount.z-player.z) > .0001;
      mount.x = player.x; mount.z = player.z;
      const animal=mount.a;
      if (airborne) player.dir = mountedTurn(player.x,player.z,headingBeforeStep,player.dir,player.y,surfaceHeight,animal.species==="boar");
      animal.group.position.set(player.x,player.y,player.z);
      animal.group.rotation.y=player.dir;
      animal.ride.airborne=!player.grounded;
      animal.ride.vy=player.vy;
      animal.animate(time,move,player.running,true);
      animal.ride.seat!.getWorldPosition(character.group.position);
      character.group.rotation.y=player.dir;
      character.riding.pitch=animal.ride.pitch;
      character.riding.wide=animal.species==="boar";
    } else if (!fainting) character.group.position.set(player.x, player.y, player.z);
    // the second jump: the character becomes a ball of fur spinning very fast, with a short ghost trail
    if (spinBall) {
      const spinning = (airJump.spin > 0 || !!roll) && !mount && !fainting;
      // it is your own character that curls and spins, with its fur and its clothes; only the streaks are extra
      spinBall.group.visible = spinning;
      spinBall.ball.visible = true;
      const centre = new THREE.Vector3(player.x, player.y + 0.62, player.z);
      if (roll) {
        // rolling: the fur turns with the distance covered, and squashes a little on a bounce
        spinBall.group.position.copy(centre);
        spinBall.group.rotation.y = player.dir;
        spinBall.ball.rotation.x = roll.angle;
        spinBall.streaks.rotation.x = -roll.angle * 0.35;
        const sq = 1 + roll.pulse * 0.18;
        spinBall.ball.scale.set(sq, 1 / sq, sq);
        spinBall.streaks.visible = Math.hypot(roll.vx, roll.vz) > 20; // the speed streaks only when it really flies
        spinBall.past.length = 0; // no ghost balls when rolling: the trail belongs to the double jump only (owner)
      } else if (spinning) {
        spinBall.ball.scale.set(1, 1, 1);
        spinBall.streaks.visible = true;
        airJump.spin += dt * Math.PI * 2 * 12; // twelve turns a second (agreed with the owner)
        spinBall.group.position.copy(centre);
        spinBall.group.rotation.y = player.dir;
        spinBall.ball.rotation.x = airJump.spin;
        spinBall.streaks.rotation.x = -airJump.spin * 0.35; // streaks drift slower than the fur: reads as a smear
        spinBall.past.unshift(centre.clone());
        spinBall.past.length = Math.min(spinBall.past.length, 9);
      } else spinBall.past.length = 0;
      spinBall.trail.forEach((m, i) => {
        const p = spinBall!.past[(i + 1) * 3 - 1];
        m.visible = false; // the smooth pink ghost balls are gone (owner: "la merda de boles roses"); the fur ball, its streaks and the backpack's shadows stay
        if (p) m.position.copy(p);
      });
      // as agreed with the owner: while it spins, the character is the fast ball of fur, with its streaks and trail
      character.group.visible = !spinning && !ride?.hidden;
      // your backpack turns with the ball, and leaves a fading shadow of itself behind on every turn (motion blur)
      const pack = character.group.userData.pack as THREE.Object3D | undefined;
      if (spinBallPack?.userData.from !== pack) {
        if (spinBallPack) spinBall.ball.remove(spinBallPack);
        for (const gh of spinBallGhosts) spinBall.group.remove(gh);
        spinBallPack = null; spinBallGhosts = [];
        if (pack) {
          const place = (o: THREE.Object3D) => {
            o.scale.setScalar(PLAYER_SCALE);
            o.position.set(0, -0.05 * PLAYER_SCALE, (pack.userData.baseZ as number) * PLAYER_SCALE);
          };
          spinBallPack = pack.clone(true);
          spinBallPack.userData.from = pack;
          place(spinBallPack);
          spinBall.ball.add(spinBallPack);
          spinBallGhosts = [0.4, 0.26, 0.15, 0.08].map((op) => {
            const pivot = new THREE.Group();
            const gh = pack.clone(true);
            gh.traverse((o) => {
              const m = o as THREE.Mesh;
              if (!m.isMesh) return;
              m.castShadow = false;
              m.material = (Array.isArray(m.material) ? m.material[0]! : m.material).clone();
              Object.assign(m.material, { transparent: true, opacity: op, depthWrite: false });
            });
            place(gh);
            pivot.add(gh);
            spinBall!.group.add(pivot);
            return pivot;
          });
        }
      }
      // each shadow lags a little further behind the real backpack
      spinBallGhosts.forEach((gh, i) => {
        gh.visible = spinning && !roll; // the backpack's fading shadows: double jump only, not when rolling
        gh.rotation.x = spinBall!.ball.rotation.x - (i + 1) * 0.3;
      });
      if (character.group.rotation.x) character.group.rotation.x = 0;
    }
    let dTurn = player.dir - character.group.rotation.y;
    dTurn = Math.atan2(Math.sin(dTurn), Math.cos(dTurn));
    character.group.rotation.y += reduced ? dTurn : dTurn * Math.min(1, dt * 12);
    character.riding.on = !!mount;
    if (mount) character.group.scale.setScalar(.51);
    else if (!fainting) character.group.scale.set(PLAYER_SCALE, PLAYER_SCALE * (player.crouching && !surf ? 0.72 : 1), PLAYER_SCALE);
    if (crash && surf && !reduced) {
      const pitch = Math.sin(Math.min(1,crash.t/.43)*Math.PI);
      const recovery = crash.squash * Math.sin((1-crash.squash)*Math.PI*1.55);
      character.group.rotation.x = pitch*.63 - recovery*.24;
      character.group.rotation.z = crash.side * (.4*pitch - .18*recovery);
      character.group.scale.y *= 1-.11*crash.squash;
    } else if (surf) character.group.rotation.z=0;
    // Slow frames can advance the stride further than the animation clock.
    character.run.on = player.running && !mount && !surf && !swimming && !roll && !ride &&
      Math.hypot(player.x-walkX, player.z-walkZ) > strideDt * 3.75;
    // getting on the train: the ride moves and turns the character itself
    const seat=restingSeat.value;
    if(seat?.s){
      character.group.position.set(seat.x,seat.s.group.position.y+(seat.bp==="stool"?.49:.39),seat.z);
      character.group.rotation.y=seat.rot;
    }
    if (ride) { character.group.position.copy(ride.pos); character.group.rotation.set(0, ride.face, 0); }
    const pose = character.flight;
    const onFoot = !ride && !mount && !roll && !surf && !swimming && !fainting && !sleeping.value;
    if (crouchKey && onFoot && player.grounded && !player.crouching) {
      character.group.scale.y = PLAYER_SCALE * (1 - .22 * Math.sin(crouchKey / .45 * Math.PI));
    }
    pose.airborne = onFoot && !player.grounded;
    pose.vy = player.vy;
    pose.impact = reduced || !onFoot || !player.grounded ? 0 : airborne ? 1 : pose.impact * Math.exp(-dt * 13);
    if (pose.impact < .005) pose.impact = 0;
    character.animate(time,
      ride ? ride.walking && ride.phase !== "wave" && ride.phase !== "hop" : walking && player.grounded && !mount,
      bodyEnergy.value,
      ride ? "normal" : sleeping.value ? "asleep" : fainting ? fainting.pose : dazed.value ? "dazed" : "normal",
      onFoot && !inside.value && player.grounded ? placePaws : undefined,
    );
  }
  updateFriends(dt, time);
  updateRoofs(dt);
  updateSafety();
  sectionPlotTrees();
  if (!inside.value) {
    syncPlots();
    clearOverheadView(choosingFurniture.value ? buildHome.value : placing.value ? roomEdit : null);
    if (realRocks?.group.visible) realRocks.update(player.x, player.z);
    if (grass?.mesh.visible) grass.update(player.x,player.z,time);
    world.ground.update(player.x, player.z); // fine land under you as you go, made a little each frame
    if (forestFloor?.group.visible) forestFloor.update(player.x, player.z, time);
    if (finds) { const f = finds.update(player.x, player.z, time); if (f !== canFind.value) canFind.value = f; }
  }
  // fires: the hearth (only while you're there) and those of nearby shelters
  if (hearth && inside.value) {
    hearth.update(dt, time);
    hearth.light.intensity *= 1.3;
  }
  const pouring = !!weather && (weather.rain > 0.5 || weather.storm);
  if (charcoalFire) {
    charcoalFire.group.visible = !inside.value && !pouring && Math.abs(player.x-camp.x)<82 && Math.abs(player.z-camp.z)<82;
    if (wonders) wonders.camp.hearthGlow.visible=charcoalFire.group.visible;
    if (charcoalFire.group.visible) charcoalFire.update(dt,time);
  }
  for (const f of shelterFires) {
    f.group.visible = !(f.group.userData.open && pouring);
    if (f.group.visible && f.group.parent && Math.abs(f.group.parent.position.x - player.x) < 60 && Math.abs(f.group.parent.position.z - player.z) < 60) f.update(dt, time);
  }
  // nearby door
  {
    let pe: Place | null = null;
    if (!inside.value && !mount) for (const l of PLACES) {
      const st = placeState.value[l.id];
      if (st !== "open" && st !== "complete") continue;
      const [px, pz] = doorOf(l);
      if (Math.abs(px - player.x) < 2.2 && Math.abs(pz - player.z) < 2.2) { pe = l; break; }
    }
    if (canEnter.value !== pe) canEnter.value = pe;
    // One target for the prompt, keyboard, touch and backpack. A resting
    // or penned animal cannot steal a meal or offer a mount from afar.
    let pa: null | { f: Beast; pantry: Food } = null, pm: Beast | null = null;
    let hint = "";
    if (!inside.value && !mount && !ride && !surf && !roll && !sleeping.value && !fainting && !feedAnim && !placing.value && !fishing && !swimming) {
      let best = 4.25, close = 6;
      for (const f of fauna) {
        if (f.pen || f.feeding || !LIKES[f.a.species]) continue;
        const dd = Math.hypot(f.x-player.x,f.z-player.z);
        if (f.pet) {
          if (f === companion.value && dd < 3.8 && RIDEABLE.includes(f.a.species)) pm = f;
          continue;
        }
        const foods = LIKES[f.a.species]!;
        const meal = foods.find(food=>pantry[food]>0);
        if (meal && dd < best) { pa = { f, pantry: meal }; best = dd; }
        else if (!meal && dd < close) {
          const seasonal = foods.filter(food=>SEASON[currentSeason()]?.some(([k])=>k===food));
          const choices = (seasonal.length ? seasonal : foods).slice(0,2).map(food=>FOOD_NAME[food][1].toLowerCase());
          hint = animalLabel(f) + " · Li agraden " + choices.join(" o ");
          close = dd;
        }
      }
    }
    animalHint.value = pa || pm ? "" : hint;
    if (canFeed.value?.f !== pa?.f || canFeed.value?.pantry !== pa?.pantry) canFeed.value = pa;
    if (canMount.value !== pm) canMount.value = pm;
    const es = inside.value || ride || (train && train.t >= train.arrive + 20) ? null : stations.find((x) => Math.hypot(x.x - player.x, x.z - player.z) < 7) || null;
    if (canStation.value !== es) canStation.value = es;
    const ps = !!inside.value && Math.hypot(player.x - INTERIOR.x, player.z - (INTERIOR.z + INTERIOR.backdrop / 2)) < 2.2;
    if (canExit.value !== ps) canExit.value = ps;
    const byFire = !fishing && fireNearby();
    canBake.value=byFire && granary.wheat>=2 && !mount && !ride && !fainting && !placing.value && !surf && !roll && !sleeping.value;
    canLure.value=granary.carrot>0 && time>=lureUntil && canHandlePet() && !mount &&
      fauna.some(f=>f.flock!==undefined && !f.pen && !f.exitPen && (f.x-player.x)**2+(f.z-player.z)**2<81);
    const tc = !torch && !inside.value && byFire;
    if (canTorch.value !== tc) canTorch.value = tc;
    const cu = !sleeping.value && !fainting && !surf && !roll && !mount && byFire && (pantry.chestnut > 0 || pantry.trout > 0);
    if (canCook.value !== cu) canCook.value = cu;
    sleepToDawn.value = canSkipNight();
    const ll = !sleeping.value && !cooking.value && !editor.value && !fainting && !ride && !mount && !surf && !roll && !placing.value && !fishing
      && player.grounded && (!full.value || sleepToDawn.value) && bedNearby();
    if (canSleep.value !== ll) canSleep.value = ll;
  }
  animateRealistic?.(time);
  {
    currentWonder.value = inside.value ? null : wonderAt(player.x, player.z);
    const zn = inside.value ? inside.value.zone : zoneOf(player.x, player.z);
    if (zn !== currentZone.value) {
      currentZone.value = zn;
    }
  }

  // what is near enough to pick up, and the animation of what you just picked up
  nearestKey = null;
  let what: null | PickupType = null;
  let best = 2.6;
  nearestPickup = null;
  for (let i = pickups.length - 1; i >= 0; i--) {
    const c = pickups[i]!;
    if (c.flies) {
      c.flies += dt / 0.55;
      const t = Math.min(1, c.flies);
      // an arc over the head that drops into the open backpack, spinning; it only shrinks as it goes in
      const bag = bagTarget();
      c.m.position.set(THREE.MathUtils.lerp(c.x, bag.x, t), THREE.MathUtils.lerp(c.y0!, bag.y, t) + Math.sin(t * Math.PI) * 1.4, THREE.MathUtils.lerp(c.z, bag.z, t));
      c.m.rotation.y += dt * 10;
      c.m.scale.setScalar(t < 0.75 ? 1 : Math.max(0.01, 1 - (t - 0.75) * 4));
      if (t >= 1) { scene.remove(c.m); pickups.splice(i, 1); }
      continue;
    }
    const d = Math.hypot(c.x - player.x, c.z - player.z);
    if (!c.picked && d < best) { best = d; nearestPickup = c; what = c.kind; }
  }
  // the nearest item glows a little so you know what you'll pick up
  for (const c of pickups) if (!c.flies) {
    const distance = Math.hypot(c.x-player.x, c.z-player.z);
    const fade = 1 - THREE.MathUtils.smoothstep(distance, 45, 61);
    if (fade > 0 && isFruitBush(c.kind)) fruitDetail(c.m, c.kind, distance);
    c.m.visible = fade > 0;
    if (c.kind === "branch" || c.kind === "trunk") {
      // Changing scale here would pull the tips off the hillside.
      looseWood.focus(c.m, c === nearestPickup);
      c.m.scale.setScalar(fade);
    } else c.m.scale.setScalar(c === nearestPickup && !isFruitBush(c.kind) ? 1.12 + Math.sin(time * 6) * .06 : fade);
  }
  // Replenish beyond the visible band as we travel, never on a timer.
  if (!inside.value && (pickups.length < 36 || Math.hypot(player.x-refillX, player.z-refillZ) > 4)) refillPickups();

  if (canPick.value !== what) canPick.value = what;
  // tree to chop
  {
    let bd = 2.6, nearestIndex = -1;
    treeIndex?.near(player.x, player.z, 3, (i) => {
      const a = worldTrees[i]!;
      const dx = a.x - player.x; if (dx > 3 || dx < -3) return;
      const dz = a.z - player.z; if (dz > 3 || dz < -3) return;
      if (missingTrees.has(a.key)) return;
      const d = Math.hypot(dx, dz);
      if (d < bd) { bd = d; nearestIndex = i; }
    });
    const b = worldTrees[nearestIndex] ?? null;
    if (b !== nearestTree) { nearestTree = b; chopProgress.value = 0; removeNotch(); }
    if (canChop.value !== !!b) canChop.value = !!b;
    if (axeRecovery > 0 && character && !mount && !stroke) {
      axeRecovery = Math.max(0, axeRecovery - dt);
      character.chop.on = axeRecovery > 0;
      character.chop.phase = 1 - axeRecovery / .78;
    } else if (chopping.value && b && !sleeping.value && !surf && !mount && !stroke) {
      player.dir = Math.atan2(b.x - player.x, b.z - player.z);
      // stand where the swing's arc brings the blade half into the trunk (not closer: the body would hit it)
      const want = 1.1 + trunkRadius(b) * 0.5, dNow = Math.hypot(b.x - player.x, b.z - player.z);
      if (Math.abs(dNow - want) > 0.05) {
        const st = Math.sign(dNow - want) * Math.min(dt * 2.5, Math.abs(dNow - want));
        [player.x, player.z] = moveOutside(player.x + Math.sin(player.dir) * st, player.z + Math.cos(player.dir) * st);
      }
      // Begin the swing once the cutting edge can actually reach the bark.
      const before = chopPhase;
      if (Math.abs(dNow - want) < .33 || chopPhase > 0) chopPhase += dt / .86;
      if (Math.floor(before - CHOP_BITE) !== Math.floor(chopPhase - CHOP_BITE)) axeStrike(b);
      if (character) { character.chop.on = true; character.chop.phase = chopPhase % 1; }
      if (chopProgress.value >= 1) { axeRecovery = .78 * (1 - CHOP_BITE); chopPhase = 0; chopping.value = false; chop(); }
    } else {
      chopPhase = 0;
      if (character) character.chop.on = false;
    }
  }
  updatePlacing(dt);
  updateGates(dt);
  updateBuilding(dt);
  updateRace();
  tickTrials();
  updateTorch(dt);
  if (fishing && fishing.phase !== "landed" && (keys.has("w") || keys.has("a") || keys.has("s") || keys.has("d") || keys.has("arrowup") || keys.has("arrowdown") || keys.has("arrowleft") || keys.has("arrowright") || Math.hypot(gx, gz) > 0.3)) stopFishing("Recull la canya.");
  updateFishing(dt);
  updateHide();
  if (skipCharge.value !== null) {
    if (walking || !player.grounded || surf || fishing || mount) cancelSkip();
    else {
      skipCharge.value=skipPower(time-skipSince);
      if(Math.abs(azimuth-skipYaw)>.012 && time-measuredAt>.08)measureThrow();
      else colourRings();
    }
  }
  updateCooking(dt);
  updateFeeding(dt);
  // falling trees
  updateShiver(dt);
  // The last strike replaces the standing instance with a hinged tree.
  // Refresh after the axe and shiver have changed the source, before either
  // the sun or the camera can draw both trunks in the same frame.
  if (!inside.value && realForest?.group.visible) {
    realForest.update(player.x, player.z, time, scene.fog instanceof THREE.Fog ? scene.fog.far : undefined);
  }
  updateFallings(dt);
  updateDebris(dt);
  for (let i = fallen.length - 1; i >= 0; i--) {
    const c = fallen[i]!;
    c.t += dt;
    const k = Math.min(1, c.t / 1.3);
    c.m.rotation.x = (Math.PI / 2 - 0.08) * k * k; // speeds up as it falls
    if (c.t > 25) { scene.remove(c.m); fallen.splice(i, 1); }
  }
  const message = what === "branch" ? "Una branca a terra." : what === "stone" ? "Una pedra a terra." : what === "trunk" ? "Un tronc a terra." : what ? PICKUP_NAME[what] : canFeed.value ? `${animalLabel(canFeed.value.f)}.` : nearestTree ? "Un arbre." : "";
  if (nearby.value !== message) nearby.value = message;

  // antenna light: points where the camera looks
  const fwd = new THREE.Vector3(-Math.sin(azimuth), 0, -Math.cos(azimuth));
  const canLight = lightOn && !sleeping.value;
  if (beamLight && focusLight) {
    beamLight.visible = canLight;
    focusLight.intensity = canLight ? 60 : 0;
    if (canLight) {
      const o = new THREE.Vector3(player.x, player.y + 2.2, player.z);
      beamLight.position.copy(o);
      beamLight.lookAt(o.clone().add(fwd));
      focusLight.position.copy(o);
      focusLight.target.position.copy(o.clone().add(fwd.clone().multiplyScalar(10)));
      player.dir = Math.atan2(fwd.x, fwd.z);
    }
  }
  // stones in flight
  for (let i = flyingStones.length - 1; i >= 0; i--) {
    const pv = flyingStones[i]!;
    let hit:ReturnType<typeof flyStone>="air";
    if(pv.skips===undefined) hit=flyStone(pv.m.position,pv.v,dt,0,waterSurfaceAt,surfaceHeight);
    else {
      // Accumulate fractional frames instead of letting the frame rate
      // decide whether the last contact hits water or the opposite bank.
      pv.carry=(pv.carry??0)+dt;
      while(pv.carry>=skipStep){
        pv.carry-=skipStep;
        hit=flyStone(pv.m.position,pv.v,skipStep,pv.budget!-pv.skips,waterSurfaceAt,surfaceHeight,p=>{
          splash(p.x,p.y,p.z,9,1.6);
          skipCount.value=++pv.skips!;
          colourRings();
        },pv.skips);
        if(hit==="sunk"||hit==="ground")break;
      }
    }
    if (pv.skips === undefined) pv.m.rotation.x += dt * 8; else pv.m.rotation.y += dt * 22;
    pv.life -= dt;
    if (hit==="sunk") {
      const p=pv.m.position;
      splash(p.x,p.y,p.z,pv.skips===undefined ? 14 : 9,pv.skips===undefined ? 3 : 1.6);
    }
    if (pv.life<=0 || hit==="sunk" || hit==="ground") {
      if (pv.skips !== undefined) skipDone(pv.skips);
      scene.remove(pv.m);
      pv.m.geometry.dispose();
      flyingStones.splice(i, 1);
    }
  }
  moveFauna(dt);
  if (time - lastMap > 0.1) {
    const free = !fishing && !surf && !roll && !mount && !ride && !inside.value && !fainting && !sleeping.value && !editor.value;
    const bank = free && riverDistance(player.x,player.z) < 10 ? nearestRiver(player.x,player.z,9) : null;
    const nearWater = !!bank && reachableBank(player,bank,waterSurfaceAt,surfaceHeight);
    riverAccess = !bucketFull.value && gardens.size > 0 && nearWater && lowBank(player, bank);
    hasGarden = false;
    if (riverAccess) for (const st of gardens.keys()) if (!st.owner) { hasGarden = true; break; }
    canSurf.value = !roll && player.grounded && nearWater && Math.hypot(bank.x+bank.fz*bank.u-player.x, bank.z-bank.fx*bank.u-player.z) < 5;
    canFish.value = nearWater && !race && !chase && !relay && !hide && !torch && !blockedCast(bank);
    spareRod.value = canFish.value && !hasRod.value && atRack();
    freeStone.value=free && practiceBank(player,surfaceHeight);
    canSkip.value = free && !placing.value && !race && !feeding.value && player.grounded && !swimming &&
      skipCount.value===null && (stones.value>0 || nearWater || freeStone.value) && (skipCharge.value!==null || aimStone(player,azimuth));
    if (!canSkip.value && skipCharge.value!==null) cancelSkip();
    if (time > rewardUntil && tripReward.value) tripReward.value = null;
    benefit.value=free && !placing.value && !race && !chase && !relay && player.grounded
      ? closestAmenity(workArea(player.x,player.z,siteTick.value),player,journal.issues.length>journal.restored,amenityFloor) : null;
    const freeTrial=free && !race && !chase && !relay && !hide && !competition.value;
    const workshopFree=freeTrial && !placing.value && !siteNear.value && !atDoor.value && !cooking.value && !chopping.value &&
      !feeding.value && !working.value && !choosingStation.value && player.grounded && !swimming;
    canSaw.value=workshopFree && atSaw();
    signalPrompt.value=workshopFree ? signalAction() : "";
    canLift.value=workshopFree && snowWell.atWinch(player.x,player.y,player.z);
    canOven.value=workshopFree && atOven(doneNear.value);
    millNear.value=workshopFree && !loading.value && !dialogOpen.value &&
      world.mills.some(m=>besideSheaves(player,m.position,m.scale.x));
    if (millNear.value && learnOven(granary)) {
      say("Has après a fer un forn de pa. Tens dues mesures de blat per a la primera fornada.");
      saveGame();
    }
    canMix.value=workshopFree && atIcebox(doneNear.value);
    if (sawOpen.value && !canSaw.value) sawOpen.value=false;
    canRelay.value=freeTrial && !signalPrompt.value && !canFlight.value && !!torch && !torch.borrowed && sky.night>=.3;
    chaseNear.value=freeTrial && !torch && fauna.some(f=>f.a.species==="squirrel" && !f.pet && !f.feeding && Math.hypot(f.x-player.x,f.z-player.z)<11);
    canRace.value = race || inside.value ? null : courses().find((c) => Math.hypot(player.x - c.gates[0]!.x, player.z - c.gates[0]!.z) < 9) || ownCourses().find((c) => Math.hypot(player.x - c.gates[0]!.x, player.z - c.gates[0]!.z) < 7) || null;
    const pen = free && player.grounded && !placing.value && !feedAnim ? nearbyPen(player.x,player.z,PEN_R+3) : null;
    if (!pen) canPen.value = null;
    else {
      let goats = 0;
      for (const f of fauna) if (f.flock !== undefined && f.pen === pen.id) goats++;
      if (canPen.value?.st !== pen || canPen.value.goats !== goats) canPen.value = { st: pen, goats };
    }
    lastMap = time;
    if (guide.value) {
      guideDistance.value = Math.round(Math.hypot(player.x-guide.value.x,player.z-guide.value.z));
      if (guide.value.waypoint && guideDistance.value < 9 && !ride) guide.value=null;
    }
    if (!inside.value && !editor.value && !loading.value && !ride && player.grounded && !fainting) {
      const trip=arrive(visited.value,player.x,player.z,player.y);
      if (trip) {
        visited.value.add(trip.zone);
        for(const site of sites) dressBed(site);
        branches.value+=trip.kit[0]; stones.value+=trip.kit[1]; logs.value+=trip.kit[2];
        if (guide.value?.id===trip.zone) guide.value=null;
        saveGame();
        tripReward.value = trip;
        rewardUntil = time + 6;
      }
    }
    if (!inside.value && !editor.value && !loading.value && !ride && !fainting && chart.visit(player.x, player.z) && mapOpen.value) preparePoints();
    if (!inside.value && miniEl.value) drawMap(miniEl.value, [player.x, player.z], 1.1);
    if (mapOpen.value && mapEl.value) {
      // as many pixels as the screen has, so names and lines are sharp; centred on you or where you dragged it, never beyond the land
      const cv = mapEl.value, z = mapZoom.value, k = Math.min(2, window.devicePixelRatio || 1);
      if (cv.width !== MAP_W * k) { cv.width = MAP_W * k; cv.height = MAP_H * k; }
      drawMap(cv, mapCentre(), z, z < .58 ? "all" : "near", k);
    }
  }
  world.update(time);
  flutter(time);
  visitKeep();
  if(mast)mast.root.rotation.y=.18*Math.sin(time*1.6);
  if(homePennants)homePennants.root.rotation.y=.12*Math.sin(time*1.7);
  if (batch) updateOven(Math.min(elapsed,.15));
  if (lifting.value || churning) updateIce(dt);
  tickSignals(time,sky.night);
  wonders?.update(time, dt, camera.position, sky.night, sky.sun*(1-cloudCover),sky.dir);
  rack?.update(camera.position.x,camera.position.z,sky.night);
  if (rack?.root.visible && pennant) {
    const near=(player.x-rackPlot[0])**2+(player.z-rackPlot[1])**2<40**2;
    pennant.wave(reduced || calm.value ? 0 : near ? time : Math.floor(time*15)/15);
  }
  schools?.update(dt,player.x,player.z,reduced || calm.value,!!fishing || !!inside.value);
  troutPool?.update(dt,player.x,player.z,reduced || calm.value || !!fishing || !!inside.value);
  grove?.update(time,player.x,player.z,sky.night,reduced);
  updateBees(!inside.value && sky.sun>.2 && (weather?.rain ?? 0)<.35 && !(forcedSnow ?? weather?.snow));
  sunPatch?.update(plots);
  if(!granary.sunSeed && player.grounded && !inside.value && !loading.value && !editor.value &&
     sunPatch?.seedAt(player.x,player.y,player.z)){
    granary.sunSeed=true;
    say("Has trobat llavors de gira-sol. Ja en pots sembrar als camps.");
    saveGame();
  }
  irises?.update(player.x, player.z, plots);
  if(!granary.seed && player.grounded && !inside.value && !loading.value && irises?.seedAt(player.x,player.y,player.z)){
    granary.seed=true;
    say("Has trobat llavors de lli. Ja en pots sembrar als camps.");
    saveGame();
  }
  butterflies?.update(time, player, pickups,
    !inside.value && sky.sun > .38 && (weather?.rain ?? 0) < .35 &&
    !(forcedSnow ?? weather?.snow) && groundLook.snowCover.value < .25, reduced || calm.value);
  // the beech wood is always misty: the view closes in and goes pale (every frame, as you walk in)
  if (scene.fog) {
    const f = scene.fog as THREE.Fog, mist = mistAt(player.x, player.z);
    f.near = THREE.MathUtils.lerp(fogBase.near, 6, mist); f.far = THREE.MathUtils.lerp(fogBase.far, 59, mist);
    f.color.copy(fogBase.color).lerp(MIST_COLOR.clone().multiplyScalar(0.25 + 0.75 * sky.sun), mist * 0.85);
    // under the trees the air is hazy and the far hills go out of sight; out in the open the long views stay
    woodHaze += (woodedAt(player.x, player.z) - woodHaze) * Math.min(1, dt * 0.8);
    const haze = woodHaze * (1 - mist);
    f.near = THREE.MathUtils.lerp(f.near, 5, haze * 0.9); f.far = THREE.MathUtils.lerp(f.far, 230, haze * 0.9);
    f.color.lerp(HAZE_COLOR.clone().multiplyScalar(0.12 + 0.88 * sky.sun), haze * 0.7);
    const density = (.34 + .95 * haze + 1.42 * mist + .76 * sky.dusk) * sky.sun * (1 - cloudCover);
    postProcess?.sunlight(world.sun, inside.value ? 0 : density);
  }

  // A second finger owns the view during an orbit or pinch. Resume from
  // that angle after a pause, without touching the chosen pitch or zoom.
  if (fingers.size) touchView.manual(now);
  else if (followingThumb && walking && !surf && !roll && !ride && !down &&
           Math.hypot(player.x - walkX, player.z - walkZ) > .001) {
    azimuth = touchView.follow(azimuth, player.dir, now, Math.min(strideDt, .1), reduced);
  }
  if (roll && Math.hypot(roll.vx, roll.vz) > 4) {
    let diff = Math.atan2(-roll.vx, -roll.vz) - azimuth;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    azimuth += reduced ? diff : diff * Math.min(1, dt * 2);
  }
  if (surf) {
    let diff = Math.atan2(-surf.fx, -surf.fz) - azimuth;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    // Keep the downstream heading in front through a bend.
    azimuth += reduced ? diff : diff * -Math.expm1(-dt * 6);
  }
  if (focusHeld && focusSwing > 0) {
    let diff = focusFace + Math.PI - azimuth;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    azimuth += reduced ? diff : diff * Math.min(1, dt * 12);
  }
  // Automatic framing only. Manual zoom retains the same boom and lens.
  // a rolled race: low and close behind the ball, so the ground rushes past
  const raceV = rolledRace() && roll ? Math.hypot(roll.vx, roll.vz) : 0;
  const inc = manualZoom.value ? Math.max(.06,tilt) : surf ? 0.16 : raceV ? Math.min(0.24, Math.max(0.06, tilt)) : Math.max(0.06, tilt);
  // past the lowest angle you look up at the sky (as in BotW): the camera comes down close and tips its gaze upwards
  const lookUp = surf || inside.value ? 0 : Math.max(0, Math.min(1, (0.06 - tilt) / 0.96));
  // The travelling camera follows the chosen heading, including in woods.
  const fixedZoom = manualZoom.value;
  let dCam = fixedZoom ? camDistance : surf ? Math.max(4.2, Math.min(camDistance, 6.4))
    : raceV ? Math.max(3.8,Math.min(camDistance,5.5)) : camDistance;
  // In portrait, preview the gift before the tap. Keep both characters in
  // view until mounting, without panning towards animals as we walk past.
  const narrow = 1 - THREE.MathUtils.smoothstep(camera.aspect, .48, .85);
  const preview = !fixedZoom && narrow && !fishing && !walking && !mount && !inside.value && !editor.value && player.grounded
    ? canFeed.value?.f ?? canMount.value : null;
  const offering = fixedZoom ? null : feeding.value ?? preview;
  portraitFocus += ((offering ? narrow : 0) - portraitFocus) * (reduced ? 1 : perFrame(.09));
  if (mount && !fixedZoom) dCam = Math.max(dCam, 5.1 + 3.2 * narrow);
  else if (offering) dCam = Math.max(dCam, 5.1 + 4.3 * narrow);
  canopyDistance = dCam;
  {
    const sx = Math.sin(azimuth), sz = Math.cos(azimuth);
    // Never look at the back of a wall.
    if (!inside.value && !roofOf && !ride) {
      for (let t = 1.2; t < dCam; t += 0.5) {
        if (1.5 + inc * t > 10) break; // above the roofs already
        const px = player.x + sx * t, pz = player.z + sz * t, gi = Math.floor(px / CELL), gj = Math.floor(pz / CELL);
        let wall = false;
        for (let i = -1; i <= 1 && !wall; i++) for (let j = -1; j <= 1 && !wall; j++) {
          for (const [ox, oz, rad, hgt] of grid.get(`${gi + i},${gj + j}`) || []) {
            if ((hgt === undefined ? rad >= 1 : hgt > 1.5 + inc * t) && Math.hypot(px - ox, pz - oz) < rad + 0.3) { wall = true; break; }
          }
        }
        if (wall) { dCam = Math.max(2.5, t - 0.6); break; }
      }
    }
  }
  if (inside.value) dCam = Math.min(dCam, 4.6);
  if (roofOf && !fixedZoom) dCam = THREE.MathUtils.lerp(dCam, Math.min(dCam, 8), roomMix); // in your own home (roof hidden), look in from above the walls
  // The overview renders from its own position. Keep the travelling
  // view ready underneath it, also when a player cancels construction.
  const underBranches = woods.update(player, dt, !fixedZoom && !!realForest?.group.visible &&
    !inside.value && !roofOf && !ride && !editor.value && !offering &&
    !surf && !roll && !raceV && !fainting && !sleeping.value && !focusHeld &&
    tilt >= .06 && dCam === canopyDistance && dCam >= 4 && dCam <= 15, canopyInView, reduced,
    walking ? player.x - walkX : 0, walking ? player.z - walkZ : 0);
  if (!fixedZoom && underBranches) dCam = THREE.MathUtils.lerp(dCam, woods.distance(dCam), underBranches);
  camDist = THREE.MathUtils.lerp(camDist, fixedZoom ? dCam : dCam * (1 - lookUp * 0.45), perFrame(dCam < camDist ? 0.35 : 0.05));
  const roomReach = roofOf ? roomArm(roofOf, blueprintById[roofOf.bp].home!, player.x, player.z, azimuth) : 1;
  const arm = THREE.MathUtils.lerp(1, roomReach, roomMix);
  // Looking over the wall trades horizontal reach for height, preserving
  // the manual viewing distance throughout the approach, including stairs.
  const alt = camDist * (fixedZoom ? Math.sqrt(1 + inc * inc - arm * arm)
    : THREE.MathUtils.lerp(THREE.MathUtils.lerp(inc,.06,underBranches),
    Math.sqrt(1 + Math.max(inc,.78) ** 2 - roomReach * roomReach),roomMix));
  // Keep the roof line clear on approach. Ease back to the travel framing as we leave.
  const farmDistance = farm ? Math.hypot(player.x - farm.root.position.x, player.z - farm.root.position.z) : Infinity;
  const gaze = inside.value ? 1.28 : mount ? 1.16 : .94 + .66 * THREE.MathUtils.smoothstep(camDist, 2.5, 5.2) + (1 - THREE.MathUtils.smoothstep(farmDistance, 12, 21)) * THREE.MathUtils.smoothstep(camDist, 5, 10) * 1.17;
  const boomAngle = azimuth + (underBranches ? woods.offset : 0);
  const cx = player.x + Math.sin(boomAngle) * camDist * arm, cz = player.z + Math.cos(boomAngle) * camDist * arm;
  // Show the jump against the terrain. Follow long falls and climbs, but
  // keep most of the first metre of ascent in frame instead of lifting the lens.
  const jumpHeight = player.grounded || ride || surf || roll || fainting || inside.value
    ? 0 : THREE.MathUtils.clamp(player.y - takeoffY, 0, Math.min(1.45, camDist * .25));
  const frameY = player.y - jumpHeight * .82 + (mount ? .17 : 0);
  // On a mount the camera can pass below the boughs without making
  // the rider crouch. Match the sightline sampled in canopyInView.
  const saddle = mount ? underBranches : 0;
  const camTarget = inside.value
    ? new THREE.Vector3(
        Math.max(INTERIOR.x - INTERIOR.wide / 2 + 0.3, Math.min(INTERIOR.x + INTERIOR.wide / 2 - 0.3, cx)),
        Math.min(INTERIOR.y + INTERIOR.alt - 0.35, player.y + Math.max(camera.aspect < .8 ? 1.73 : 1.3, alt) + 1.1),
        Math.max(INTERIOR.z - INTERIOR.backdrop / 2 + 0.3, Math.min(INTERIOR.z + INTERIOR.backdrop / 2 - 0.1, cz)))
    : new THREE.Vector3(cx, Math.max(
      THREE.MathUtils.lerp(frameY + alt + 1.5, frameY + SADDLE_LENS - .17, saddle),
      heightAt(cx, cz) + 1.2 - .2*saddle,
    ), cz);
  const cameraRock = !inside.value && atShelter(cx,cz);
  if (cameraRock) camTarget.y = Math.min(camTarget.y, cameraRock.floor+3.12);
  // The overhead plan borrows the lens for rendering only. Continue
  // following the player from the previous travel pose, never from a
  // point above the canopy when closing a plan or switching views.
  // An intentional orbit, zoom or resize gives control back immediately.
  if (castView && (castView.angle!==azimuth || castView.tilt!==tilt ||
      castView.zoom!==camDistance || castView.aspect!==camera.aspect)) castView=null;
  if (castView) {
    camTarget.copy(castView.eye);
    if (!fixedZoom && !reduced && fishing?.phase === "landed") {
      const t = fishing.t;
      const zoom = THREE.MathUtils.smoothstep(t, .06, .82) * (1-THREE.MathUtils.smoothstep(t, haulSeconds-.55, haulSeconds));
      camTarget.lerp(castView.nearEye,zoom);
      castView.focus.lerpVectors(castView.target,castView.nearTarget,zoom);
    }
  }
  if (rockFirstPerson) camera.position.copy(rockOrbit);
  else if (planCamera) camera.position.copy(travelEye);
  // A fast-travel jump can put the old camera on the other side of a hill.
  if (reduced || camera.position.distanceToSquared(camTarget) > 45 * 45) camera.position.copy(camTarget);
  else {
    // Dampen the orbit relative to the moving pivot. World-space lag
    // increased the distance at every acceleration, then zoomed back in.
    if (!ride && !castView && !inside.value && !editor.value &&
        Math.abs(player.x-walkX)<3 && Math.abs(player.z-walkZ)<3) {
      camera.position.x += player.x-walkX;
      camera.position.z += player.z-walkZ;
    }
    // When the boom is already easing in, a second long camera lag
    // can still drag the lens through the trunk we just cleared.
    const follow = walking ? .08 + .15 * underBranches : .08;
    const ease = perFrame(surf ? 0.16 : castView ? .125 : follow);
    if (fixedZoom && !inside.value && !ride && !castView && !editor.value) {
      // Interpolating points along a chord zoomed in on every quick orbit.
      // Ease heading and radius independently, then resolve real obstacles.
      const dx = camera.position.x-player.x, dz = camera.position.z-player.z;
      const start = Math.atan2(dx,dz), delta = boomAngle-start;
      const angle = start + ease*Math.atan2(Math.sin(delta),Math.cos(delta));
      const radius = THREE.MathUtils.lerp(Math.hypot(dx,dz),camDist*arm,ease);
      camera.position.set(player.x+Math.sin(angle)*radius,
        THREE.MathUtils.lerp(camera.position.y,camTarget.y,ease), player.z+Math.cos(angle)*radius);
    } else camera.position.lerp(camTarget,ease);
  }
  // a jolt: an axe blow, a tree hitting the ground
  if (camShake > 0.002 && !reduced) {
    camera.position.x += (Math.random() - 0.5) * camShake; camera.position.y += (Math.random() - 0.5) * camShake;
    camShake *= Math.max(0, 1 - dt * 9);
  } else camShake = 0;
  // Speed is conveyed by wind, wake and edge streaks, with a stable lens.
  {
    const rollV = roll && !roll.charge ? Math.hypot(roll.vx, roll.vz) : 0;
    const v = surf ? surf.v : rollV;
    // A wall limits the camera to just behind the character at the doorway.
    const roomFov = 64 + 14 * (1 - THREE.MathUtils.smoothstep(camera.aspect, .48, 1));
    // A close branch can bring the lens to 2.85 m. At phone aspect
    // ratios preserve the width of the usual 4.85 m view as it moves in.
    const forestFov = 27 * narrow * woods.framing * THREE.MathUtils.clamp((UNDER_BRANCHES - camDist) / 2, 0, 1);
    const widen = mount ? THREE.MathUtils.lerp(5*narrow, riderFov(camDist, narrow) - 50, saddle) : Math.max(14 * portraitFocus, forestFov);
    const fov = fixedZoom ? 50 : inside.value ? roomFov : 50 + widen;
    if (raceV && !fixedZoom && !reduced) {
      const k = Math.max(0, raceV - 14) * 0.0025;
      camera.position.x += Math.sin(time * 31) * k; camera.position.y += Math.sin(time * 27 + 1) * k;
    }
    // the wind in your ears grows with the speed
    const gust = Math.max(rollV ? Math.min(1, Math.max(0, (rollV - 8) / 16)) * (raceV ? 1 : 0.7) : 0,
      !inside.value && !ride ? rimWind(player.x,player.z,player.y,time)*.28 : 0);
    if (sound.value && soundModule && (Math.abs(gust - windLevel) > 0.02 || (!gust && windLevel))) { windLevel = gust; soundModule.wind(gust); }
    // the ball on the ground: a rumble that rises in pitch with the speed (and the whirr of gathering speed on the spot)
    const turn = roll ? (roll.charge ? 6 + 20 * roll.charge : player.grounded ? rollV : 0) : 0;
    if (sound.value && soundModule && Math.abs(turn - rumbleLevel) > 0.4) { rumbleLevel = turn; soundModule.rumble(turn / 26); }
    // lines at the edges of the screen from 15 m/s
    const lines = reduced ? 0 : Math.round(Math.min(1, Math.max(0, (rollV - 15) / 9)) * 10) / 10;
    if (speedLines.value !== lines) speedLines.value = lines;
    if (Math.abs(camera.fov - fov) > 0.05) { camera.fov += (fov - camera.fov) * perFrame(mount && fov > camera.fov ? .38 : .06); camera.updateProjectionMatrix(); }
    if (surf && !fixedZoom && !reduced) {
      const k = Math.max(0, v - 10) * 0.004;
      camera.position.x += Math.sin(time * 31) * k; camera.position.y += Math.sin(time * 27 + 1) * k;
    }
  }
  // on steep slopes the camera can never go below ground (not even while moving)
  if (!inside.value && !ride) camera.position.y = Math.max(camera.position.y,
    Math.max(heightAt(camera.position.x,camera.position.z),vaultFloor(camera.position.x,camera.position.z,heightAt)) + 1);
  // Resolve the *smoothed* camera as it rotates. When a wall is nearer
  // than the character's shoulders, look out from eye height instead.
  let closeView = false;
  const byKeep = Math.abs(player.x-keep.x)<18 && Math.abs(player.z-keep.z)<18 &&
    wonders && player.y<wonders.hillfort.root.position.y+5;
  const byRack = rack && Math.abs(player.x-rackPlot[0])<22 && Math.abs(player.z-rackPlot[1])<22 &&
    player.y<rack.root.position.y+3.9;
  const byHut = Math.abs(player.x-camp.x)<32 && Math.abs(player.z-camp.z)<32 && player.y<camp.y+2.7;
  if (wonders && grove && !inside.value && !ride && !editor.value &&
    (byKeep || byHut || byRack || (Math.abs(player.x-chestnut.x)<32 && Math.abs(player.z-chestnut.z)<32))) {
    const dx = camera.position.x-player.x, dz = camera.position.z-player.z;
    const dist = Math.hypot(dx,dz);
    if (dist > .001) {
      const free = byKeep
        ? wonders.hillfort.armLength(player.x,player.z,dx/dist,dz/dist,dist)
        : byHut ? clearWalls(wonders.camp.colliders,player.x,player.z,dx/dist,dz/dist,dist)
        : byRack && rack ? clearWalls(rack.solids,player.x,player.z,dx/dist,dz/dist,dist)
        : grove.armLength(player.x,player.z,dx/dist,dz/dist,dist);
      if (free < dist) {
        const ratio = free/dist;
        camera.position.x = player.x+dx*ratio;
        camera.position.z = player.z+dz*ratio;
        camera.position.y = frameY + 1.65 + Math.min(.95,inc*free);
      }
      const underRoof = byHut && camp.indoors(player.x,player.z);
      closeView = free < (underRoof || byKeep || (byRack && free<dist) ? 2.55 : 1.28);
      if (underRoof) {
        // Keep the eye below the lintel when looking in from the yard.
        // Against the back wall look through the door at standing height.
        camera.position.y = Math.min(camera.position.y,camp.y + (closeView ? 1.47 : 1.92));
      }
      if (closeView && character) character.group.visible = false;
    }
  }
  if (!inside.value && !ride && !editor.value && !closeView && !cameraRock) {
    clearTerrain(camera.position,player,lineAt(player.x,player.z) ? groundWithVault : surfaceHeight,castView ? Infinity : Math.hypot(camDist,alt+1.6)+2);
  }
  // Keep the travelling pose while looking from eye level. Easing
  // from a zero-length arm would trap the player in first person.
  const atEye = rockFirstPerson;
  rockFirstPerson = false;
  if (!inside.value && !ride && !editor.value && !closeView && !castView && !roofOf) {
    rockOrbit.copy(camera.position);
    const cave = shelterLens(caves(),camera.position,player,atEye,narrow);
    if (cave ?? (farmCamera.lens(camera.position,player,surfaceHeight,atEye) ||
        (player.grounded && cliffLens(camera.position,player,surfaceHeight,atEye,mount ? MOUNT_REACH : 0)))) {
      closeView = true;
      rockFirstPerson = true;
      // The walking eye sits inside the saddle. Use the rider's seat
      // and scale, also when the animal pitches up on a ledge.
      if (mount && character) camera.position.y = character.group.position.y + 1.57 * character.group.scale.y;
      if (character) character.group.visible = false;
    }
  }
  const pan = reduced ? 1 : perFrame(mount ? .18 : .1);
  const nose = mount && !closeView ? riderOffset(player.dir, azimuth, narrow) : 0;
  offerFrame.x += ((offering ? (offering.x-player.x)*.46 : nose * Math.cos(azimuth)) - offerFrame.x)*pan;
  offerFrame.y += ((offering ? (offering.z-player.z)*.46 : -nose * Math.sin(azimuth)) - offerFrame.y)*pan;
  const focusHeight = THREE.MathUtils.lerp(gaze, 1.2, portraitFocus);
  if (castView) camera.lookAt(castView.focus);
  else if (closeView) camera.lookAt(camera.position.x-Math.sin(azimuth), camera.position.y-inc, camera.position.z-Math.cos(azimuth));
  else camera.lookAt(player.x+offerFrame.x, frameY + focusHeight + lookUp * camDist * 1.5, player.z+offerFrame.y);
  // Keep the face and the hearth above the touch actions at short
  // distances, both under a roof and below low branches.
  const roomOffset = touch.value && roofOf && !ride && !closeView && !mount ? roomMix * narrow * (cooking.value ? .06 : .125) : 0;
  const framing = castView || mount ? 0 : roomOffset || (.07 + narrow * .105) * woods.framing;
  roomPitch += (framing - roomPitch) * (reduced ? 1 : perFrame(.12));
  if (roomPitch > .0001) camera.rotateX(-roomPitch);
  if (!inside.value && !ride && !editor.value && !closeView && !cameraRock && !roofOf && !castView) {
    // The centre ray can clear a rock while a wide corner still cuts
    // through it. Reframe after lifting, then clear the new pitch too.
    const extra = nearPlaneLift(camera, surfaceHeight);
    if (extra > 0) {
      camera.position.y += extra;
      camera.lookAt(player.x+offerFrame.x, frameY + focusHeight + lookUp * camDist * 1.5, player.z+offerFrame.y);
      if (roomPitch > .0001) camera.rotateX(-roomPitch);
      camera.position.y += nearPlaneLift(camera, surfaceHeight);
    }
  }
  // on the platform, seeing the little one off: the camera stays put and watches the door, then the train
  if (ride && ride.phase !== "fade") {
    camera.position.copy(ride.cam);
    const look = ride.phase === "go" && train ? train.g.localToWorld(new THREE.Vector3(-TRAIN.W / 2, TRAIN.BASE + 1.4, -TRAIN.GAP + TRAIN.DOOR_Z)) : new THREE.Vector3(ride.pos.x, ride.pos.y + 0.9, ride.pos.z);
    camera.lookAt(look);
  }
  if (editor.value && !created.value && character && !ride) {
    // Frame the avatar in the space left by the editor. Do not change the player's heading.
    const portrait = window.innerWidth <= 760 && window.innerHeight > 500;
    // Leave room for the antenna above the hat in the mobile editor.
    const distance = portrait ? 8.25 : 3.65;
    const panel = Math.min(415, window.innerWidth * 0.53);
    const offset = portrait ? 0 : panel / window.innerHeight * distance * 0.46;
    const a = inside.value ? 0 : 0.42;
    camera.position.set(player.x + Math.sin(a) * distance, player.y + 1.24, player.z + Math.cos(a) * distance);
    camera.lookAt(player.x + offset * Math.cos(a), player.y + (portrait ? -1.23 : 0.94), player.z - offset * Math.sin(a));
    character.group.rotation.y = a - 0.14;
  }
  const overhead = choosingFurniture.value ? buildHome.value : placing.value ? roomEdit : null;
  planCamera = !ride && (!!overhead?.s || siteOverview.value);
  if (planCamera) travelEye.copy(camera.position);
  if (overhead?.s && !ride) {
    frameRoom(overhead, camera);
    if (character) character.group.visible = false;
  } else if (siteOverview.value && placing.value && !ride) {
    frameSite(camera, placing.value, dt);
  }
  groundLook.contact.value.set(player.x, player.y, player.z, inside.value || mount || surf ? 0 : 1);
  advanceDay(dt);
  updateSky();
  if (inside.value && needsOutsideView(outsideLight, sky.sun, sky.dusk, cloudCover)) photoOfOutside(inside.value);
  followLight(world.sun, sky.dir, player, !!occlusion.depth);
  if (character?.group.visible && character.bulbs[0]) {
    const bulb = character.bulbs[0];
    bulb.getWorldPosition(antennaGlow.position);
    // Offset by the size of the emitter to avoid a hot spot inside its glass.
    antennaGlow.position.y += .14;
    const brightness = (bulb.material as THREE.MeshStandardMaterial).emissiveIntensity;
    antennaGlow.intensity = (inside.value ? .28 : .02 + .61 * (1 - sky.sun)) * brightness;
  } else antennaGlow.intensity = 0;
  camera.updateMatrixWorld();
  backlightPlants(sunInView.set(sky.dir.x, sky.dir.y, sky.dir.z).transformDirection(camera.matrixWorldInverse), 1.2 * sky.sun * (1 - cloudCover));
  if (stars) stars.points.position.copy(camera.position);
  if (dome) dome.mesh.position.copy(camera.position);
  if (home && time - lastWeather > 900) void refreshWeather(); // every 15 minutes
  // snow settles while it falls (all white in about two minutes of heavy snow) and melts slowly afterwards
  {
    const falling = forcedSnow ?? weather?.snow ?? 0;
    const cover = groundLook.snowCover;
    const snowy = snowUnderfoot();
    const contact = snowy && player.grounded && !inside.value && !ride && !surf && !sleeping.value &&
      !swimming && !wading && !fainting && !editor.value && waterSurfaceAt(player.x,player.z)===null &&
      Math.abs(player.y-trackHeight(player.x,player.z))<.05 && !steepFace(player.x,player.z);
    const paw=contact && !roll && !mount && character ? character.feet[character.gait.strike] : undefined;
    tracks?.update(dt,player.x,player.z,paw ? character!.group.rotation.y : player.dir,contact,falling,
      !!roll,paw,mount?.a.ride.strikes);
    cover.value = forcedSnow !== null ? forcedSnow : Math.max(0, Math.min(1, cover.value + (falling > 0 ? (dt * falling) / 120 : -dt / 300)));
  }
  if (weather && (weather.rain || weather.snow)) {
    if (!precip) { precip = buildPrecipitation(); scene.add(precip.lines, precip.flakes); }
    const wind = Math.min(1, weather.wind / 40) * 6;
    precip.update(dt, camera.position.x, camera.position.y, camera.position.z, inside.value ? 0 : weather.rain, inside.value ? 0 : weather.snow, wind, wind * 0.4);
  } else if (precip) { precip.lines.visible = false; precip.flakes.visible = false; }
  // lightning: now and then, the whole sky lights up for an instant
  if (weather?.storm && !reduced) {
    if (time > nextFlash) { flash = 0.18; nextFlash = time + 6 + Math.random() * 16; }
    if (flash > 0) { flash -= dt; scene.backgroundIntensity = flash > 0 ? 1.2 : 0.03 + 0.97 * sky.sun; world.sun.intensity = flash > 0 ? 3 : world.sun.intensity; if (flash <= 0) updateSky(true); }
  }

  if (!fainting && !ride && !calm.value && health.value <= 0) startFainting();
  updateFainting(dt);
  updateTrain(dt);
  updateQuestionMarks();
  if (farm) {
    farm.update(valley, time, reduced || calm.value, player.x, player.z, sky.sun);
    nearFarm.value = !inside.value && Math.hypot(player.x - farm.root.position.x, player.z - farm.root.position.z) < 18;
  }
  if(editor.value && created.value && editorPanel.value && renderer && character && !ride) {
    fitting ||= fittingRoom(realistic?.materials.wood);
    fitting.draw(renderer,scene.environment,character.group,editorPanel.value,previewTurn,look.complement === "hat");
    return;
  }
  if (++frameCount % quality.shadowEvery === 0) renderer!.shadowMap.needsUpdate = true;
  if (!inside.value) {
    farmCover.update(camera.position, farm?.root.position);
    occlusion.terrain = world.ground.frame(camera, farmCover);
  }
  const reflectionY = prepareWaterMirror();
  if (!inside.value) {
    if (grass?.mesh.visible) grass.frame(camera, farmCover);
    const reflect = reflectionY !== undefined || !!waterMirror?.active;
    const redraw = occlusion.shadows.update(camera, world.sun, renderer!.shadowMap.needsUpdate, reflect);
    renderer!.shadowMap.needsUpdate = redraw;
    occlusion.height = renderer!.domElement.height;
    frameScenery(camera, redraw ? world.sun : undefined, occlusion, realForest?.group, realRocks?.group, forestFloor?.group);
  }
  if (occlusion.depth) occlusion.depth.root.visible = !inside.value && !!realForest?.group.visible;
  if (reflectionY !== undefined) {
    drawWaterMirror(reflectionY);
    // The mirror already updated the whole scene, including hidden plants.
    // No simulation step runs between these two views. The player's camera,
    // frustum and instance prefixes are still evaluated independently.
    const auto = scene.matrixWorldAutoUpdate;
    scene.matrixWorldAutoUpdate = false;
    try { postProcess!.render(); }
    finally { scene.matrixWorldAutoUpdate = auto; }
  } else if (postProcess) postProcess.render(); else renderer!.render(scene, camera);
  if (!manual && !inside.value && warmup) {
    try { warmup.step(renderer!, camera); }
    catch (error) {
      warmup.dispose();
      warmup = undefined;
      if (import.meta.dev) console.warn("Geometry warmup stopped", error);
    }
  }
}
// the rivers show the trees and banks upside down: one more small drawing of the world, every other frame,
// only near a river, outdoors and on the stronger quality levels
let waterMirror: import("~/lib/game/waterMirror").WaterMirror | null = null, waterMirrorAsked = false;
const waterMeshes: THREE.Mesh[] = [];
function prepareWaterMirror() {
  if (!postProcess || quality.trees < 42 || inside.value) { waterMirror?.off(); return; } // the two lowest levels go without the mirror
  const y = riverSurfaceNear(player.x, player.z);
  if (y === null || camera.position.y < y + 0.1) { waterMirror?.off(); return; }
  if (!waterMirror) {
    if (!waterMirrorAsked) {
      waterMirrorAsked = true;
      scene.traverse(o => { if (o instanceof THREE.Mesh && o.userData.kind === "water") waterMeshes.push(o); });
      void import("~/lib/game/waterMirror").then(m => {
        if (renderer) waterMirror = m.createWaterMirror(waterMeshes, touch.value ? 384 : 640);
      });
    }
    return;
  }
  // The two highest levels refresh shadows on even frames. Spend the
  // intervening frames on the mirror. needsDraw still forces a fresh view
  // when the previous crop doesn't cover the water after a camera change.
  if (waterMirror.needsDraw(camera, y, frameCount % 2 === 0, occlusion.terrain)) return y;
}
function drawWaterMirror(y: number) {
  // small plants and the water itself are left out of the picture
  const hidden = [grass?.mesh, forestFloor?.group, board?.wake.mesh, plotGuide, bridgeGuide, plotRings, roomGuide, ...waterMeshes].filter((o): o is THREE.Group | THREE.Mesh => !!o && o.visible);
  for (const o of hidden) o.visible = false;
  try { waterMirror!.draw(renderer!, scene, camera, y, occlusion.terrain); }
  finally { for (const o of hidden) o.visible = true; }
}

/* ---------- fainting ----------
   If an impact takes the last health point you get dizzy, stop, and keel over on your side. The screen goes dark, a line says
   what happened, and you wake up lying in the bed at home with a little of both. Nothing you learned is lost. */
type Fainting = { t: number; done: boolean; pose: "dazed" | "asleep"; bed: BedSpot | null; fell: boolean };
let fainting: Fainting | null = null;
const white = ref(0);
const black = ref(0);
const blackText = ref("");
const questionMarks = new THREE.Group();
const FAINT = { dizzy: 1.4, down: 2.8, dark: 3.8, carried: 5.6, light: 6.8, up: 8.2 };
function startFainting() {
  if (fainting || !scene) return;
  releaseKeys();
  player.goal = null;
  fainting = { t: 0, done: false, pose: "dazed", bed: null, fell: false };
  say("Has perdut tota la salut. Et porten a casa.");
}
function updateFainting(dt: number) {
  if (!fainting || !character) return;
  const o = fainting;
  o.t += dt;
  const t = o.t;
  // dizzy on your feet, then down on your side (the character does both itself: "dazed" wobbles, "asleep" lies down)
  o.pose = t < FAINT.dizzy ? "dazed" : "asleep";
  if (t >= FAINT.dizzy + 0.45 && !o.fell) {
    o.fell = true;
    camShake = Math.max(camShake, 0.1);
    spawnDebris(player.x, player.y + 0.1, player.z, 10, { colors: ["#cdbf9c", "#a89a7a"], speed: 1.6, up: 0.8, size: 0.04 });
  }
  // the screen goes dark and says what happened
  if (t > FAINT.down && t < FAINT.dark) black.value = Math.min(1, (t - FAINT.down) / (FAINT.dark - FAINT.down));
  if (t >= FAINT.dark && !o.done) {
    o.done = true;
    black.value = 1;
    blackText.value = "T'has desmaiat. T'han portat a casa.";
    const house_ = lastHouse || PLACES.reduce((m, l) => (Math.hypot(l.pos[0] - player.x, l.pos[1] - player.z) < Math.hypot(m.pos[0] - player.x, m.pos[1] - player.z) ? l : m), PLACES[0]!);
    enter(house_);
    o.bed = bedSpot(); // the bed of the room
    health.value = 60;
    bodyEnergy.value = Math.max(bodyEnergy.value, 60);
    saveGame();
  }
  // lying in the bed until you get up
  if (o.bed && t < FAINT.up) { player.x = o.bed.x; player.z = o.bed.z; player.y = o.bed.y; player.dir = o.bed.dir; player.vy = 0; }
  if (t >= FAINT.carried) {
    black.value = Math.max(0, 1 - (t - FAINT.carried) / (FAINT.light - FAINT.carried));
    if (black.value < 0.5) blackText.value = "";
  }
  character.group.position.set(player.x, player.y, player.z);
  if (t >= FAINT.up) {
    // up and beside the bed, still dizzy for a while
    if (o.bed) { player.x = o.bed.x + o.bed.hz * 1.1; player.z = o.bed.z - o.bed.hx * 1.1; player.y = o.bed.y - 0.6; }
    dazedUntil.value = Date.now() + 12_000;
    scene.add(questionMarks);
    say("Ja ets a casa. Dorm al llit per recuperar tota la salut.");
    fainting = null;
    black.value = 0; blackText.value = "";
    saveGame();
  }
}
// question marks spinning around the head while you're dazed
function prepareQuestionMarks() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const x = c.getContext("2d")!;
  x.font = "bold 54px sans-serif"; x.textAlign = "center"; x.textBaseline = "middle";
  x.lineWidth = 6; x.strokeStyle = "#2a2a2a"; x.strokeText("?", 32, 34);
  x.fillStyle = "#fff4c2"; x.fillText("?", 32, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 3; i++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthWrite: false }));
    sp.scale.setScalar(0.3);
    questionMarks.add(sp);
  }
}
function updateQuestionMarks() {
  const on = dazed.value && !fainting;
  questionMarks.visible = on;
  if (!on) return;
  questionMarks.position.set(player.x, player.y + 2.1, player.z);
  questionMarks.children.forEach((sp, i) => {
    const a = time * 2.2 + (i * Math.PI * 2) / 3;
    sp.position.set(Math.cos(a) * 0.65, Math.sin(time * 3 + i) * 0.15, Math.sin(a) * 0.8);
  });
}

const canvasSize = new THREE.Vector2();
function onResize() {
  if (!renderer || !canvasEl.value) return;
  const w = canvasEl.value.clientWidth, h = canvasEl.value.clientHeight;
  renderer.getSize(canvasSize);
  if (canvasSize.x !== w || canvasSize.y !== h) renderer.setSize(w, h, false);
  postProcess?.size(w, h);
  camera.aspect = w / h;
  if (choosingFurniture.value) { roomAspect.value = camera.aspect; roomHeight.value = window.innerHeight; }
  camera.updateProjectionMatrix();
  // Resizing reallocates the canvas while the workbench has paused the valley.
  if (sawOpen.value && network.state.value!=="inside" && !contextLost) {
    if (postProcess) postProcess.render();
    else renderer.render(scene,camera);
  }
}

onMounted(() => {
  touch.value = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  migrateLegacySave();
  let restoreBridge: string | undefined;
  if(roomsAvailable)network.resumeLast();
  try {
    const savedZoom = Number(localStorage.getItem(ZOOM_KEY));
    if (savedZoom >= 2.5 && savedZoom <= 60) {
      manualZoom.value = true;
      camDist = camDistance = savedZoom;
    }
    const setting = localStorage.getItem("game-graphics");
    if (setting === "lite" || setting === "high" || setting === "compact") graphics.value = setting;
    const p = JSON.parse(localStorage.getItem(WEATHER_KEY) || "null");
    if (p && typeof p.lat === "number" && typeof p.lon === "number") { home = { lat: p.lat, lon: p.lon }; weatherOn.value = true; lastWeather = -1e9; }
  } catch { /* no place */ }
  if (import.meta.dev && new URLSearchParams(location.search).get("temporal") === "1") {
    temporalLab.value = true;
    graphics.value = "temporal";
  }
  reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || "null");
    if (d) {
      Object.assign(granary,readGranary(d.granary));
      beeLore.value=d.beeLore===true;
      flightBest.value=readFlight(d.flightBest);
      sawBest.value=sawRecord(d.sawBest);
      icePlan.value=d.icePlan===true;
      signals.value=readSignals(d.signals);
      bucketFull.value = d.bucketFull === true;
      if (typeof d.bridge === "string") restoreBridge = d.bridge;
      Object.assign(valley, readValley(d.valley));
      branches.value = d.branches || 0; stones.value = d.stones || 0; logs.value = d.logs || 0; bodyEnergy.value = restoreMeter(d.bodyEnergy); health.value = restoreMeter(d.health); if (d.pantry) for (const k of Object.keys(pantry) as (keyof typeof pantry)[]) pantry[k] = Number(d.pantry[k]) || 0; shelters.value = d.shelters || [];
      for (const [k, t] of (d.chopped || []) as [string, number][]) if (Date.now() - t < 3 * 864e5) chopped.set(k, t);
      for (const b of (d.builds || []) as SiteLite[]) if (blueprintById[b.bp]) sites.push({ ...b, s: null, solids: [], fire: null });
      keepOpened = d.keepOpened === true;
      if (Array.isArray(d.gatheredWeek)) {
        const week = groveWeek();
        gatheredWeek.forEach((_, i) => { if (d.gatheredWeek[i] === week) gatheredWeek[i] = week; });
      }
      visited.value = explored(d.excursions);
      chart.restore(d.chart);
      for (const e of excursions) if (visited.value.has(e.zone)) chart.visit(e.x, e.z);
      for (const entry of shelters.value) if (Array.isArray(entry)) chart.visit(entry[0], entry[1]);
      for (const place of PLACES) if (place.id === d.lastHouse) chart.visit(place.pos[0], place.pos[1]);
      Object.assign(journal,journalFrom(d.journal));
      showGhost.value=d.showGhost!==false;noticesOn.value=d.noticesOn!==false;
      if (Array.isArray(d.found)) found.value = new Set(d.found as string[]);
      if (Array.isArray(d.petNames)) savedNames = d.petNames;
      if (Array.isArray(d.petPens)) savedPens = d.petPens;
      if (Array.isArray(d.pets)) { savedFriends = d.pets; savedActive = d.following; }
      if (Array.isArray(d.penned)) savedPenned = (d.penned as [string, string][]).filter((p) => Array.isArray(p) && p.length === 2);
      lastReview.value = d.lastReview || {}; lastHouse = (d.lastHouse && placeById[d.lastHouse]) || null; calm.value = !!d.calm; raceBest.value = d.raceBest && typeof d.raceBest === "object" ? d.raceBest : {}; raceRuns.value = d.raceRuns && typeof d.raceRuns === "object" ? d.raceRuns : {}; skipBest.value = Number(d.skipBest) || 0; diveBest.value = Number(d.diveBest) || 0; hasRod.value = !!d.rod;
      if (d.pos && Math.abs(d.pos[0]) < WORLD.W / 2 && Math.abs(d.pos[1]) < WORLD.D / 2) { player.x = d.pos[0]; player.z = d.pos[1]; }
    }
  } catch { /* start again */ }
  if (!player.x && !player.z) { const l = placeById["fonaments/0"]!; player.x = l.pos[0] + 1; player.z = l.pos[1] + MASIA.frontZ + 6.6; } // on the open ground in front of the door
  farmCamera.restore(player);
  if (reduced) calm.value = true;

  player.y = Math.max(heightAt(player.x, player.z), vaultFloor(player.x,player.z,heightAt));
  // MSAA runs on the HDR scene target. The output canvas needs no second resolve.
  // on a Retina screen, twice the pixels in each direction would make the graphics card do four times the work
  renderer = new THREE.WebGLRenderer({ canvas: canvasEl.value!, antialias: false, powerPreference: "high-performance" });
  checkSceneColor();
  renderer.setPixelRatio(Math.min(touch.value ? 1 : 1.5, window.devicePixelRatio));
  renderer.debug.checkShaderErrors = import.meta.dev; // asking for errors makes the browser wait for each shader
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene();
  installSiteLights(renderer, scene, siteLights);
  renderer.domElement.addEventListener("webglcontextlost", loseGraphics);
  renderer.domElement.addEventListener("webglcontextrestored", restoreGraphics);
  scene.matrixAutoUpdate = false; // identity root, let moving children update themselves
  if (!touch.value) {
    // Shadow traversal follows scene order. Static depth has to precede every dynamic mesh.
    occlusion.depth = new ForestDepth(SUN_LAYER);
    scene.add(occlusion.depth.root);
  }
  prepareQuestionMarks();
  queueMicrotask(() => buildStations());
  scene.background = new THREE.Color(P.sky);
  camera = new THREE.PerspectiveCamera(50, 1, 0.3, 1600);
  camera.position.set(player.x + 5.8, player.y + 3.2, player.z + 8.6);
  camera.lookAt(player.x, player.y + 1.6, player.z);
  // every download starts now, all at once, while the land is being built (they used to queue one after another)
  void modelLibrary();
  const textures = loadRealistic(renderer, useHD(), fraction => {
    if (renderer && loading.value && !loadFailed.value)
      loadProgress.value = Math.max(loadProgress.value, 5 + Math.floor(52 * fraction));
  });
  for (const part of [() => import("~/lib/game/realTrees"), () => import("@dgreenheck/ez-tree"), () => import("~/lib/game/realRocks"), () => import("~/lib/game/postProcess"), () => import("~/lib/game/grass"), () => import("~/lib/game/forestFloor")]) void part().catch(() => {});
  world = buildWorld(currentSeason(), catLabel);
  tracks = snowTracks(trackHeight);
  scene.add(tracks.mesh);
  // leaves under the beeches: copper while they are fresh (autumn, winter), dull brown the rest of the year
  { const s = currentSeason(); if (s === "winter" || s === "autumn") groundLook.beechLitter.value.setRGB(1.3, 0.74, 0.4); else groundLook.beechLitter.value.setRGB(0.82, 0.62, 0.44); }
  world.ground.update(player.x, player.z, 9); // the fine land where you start, before anything shows
  scene.add(world.group, antennaGlow);
  house = buildInterior();
  scene.add(house.group);
  hearth = createFire(1);
  hearth.group.position.set(HEARTH_FIRE.x, HEARTH_FIRE.y, HEARTH_FIRE.z);
  hearth.light.castShadow = true;
  hearth.light.shadow.camera.far = 14; // only the room: by default it would draw everything within 500 m, six times
  scene.add(hearth.group);
  world.solids.push(...house.solids);
  wonders = buildWonders(player);
  for(const stack of bankMarkers(surfaceHeight)){
    bankStones.push(stack);
    wonders.group.add(stack);
    wonders.solids.push([stack.position.x,stack.position.z,.28,1.3]);
  }
  lookoutKite=makeKite(textiles[windPattern]);
  // Tie the line to the north-west post, leaving the view across the falls free.
  lookoutKite.mesh.position.set(rim.x-2.65,rim.y+1.11,rim.z-1.84);
  lookoutKite.mesh.rotation.y=Math.PI*.81;
  lookoutKite.mesh.scale.setScalar(1.67);
  wonders.group.add(lookoutKite.mesh);
  wonders.well.lift(0,icePlan.value);
  charcoalFire = createFire(.67);
  charcoalFire.group.remove(charcoalFire.light);
  charcoalFire.group.position.set(camp.hearth[0]-camp.x,.16,camp.hearth[1]-camp.z);
  wonders.camp.root.add(charcoalFire.group);
  grove=makeChestnut(surfaceHeight,currentSeason());
  comb=wildComb();
  grove.group.add(comb);
  swarm=foragers();
  scene.add(swarm.mesh);
  wonders.group.add(grove.group);
  for(const [x,z] of signalPosts) wonders.solids.push([x,z,.64,2.28]);
  wonders.solids.push(...grove.solids);
  schools=feedingPools(waterSurfaceAt,nearestRiver);
  wonders.group.add(schools.group);
  const [rx,rz,ra,rw,rd]=rackPlot;
  // A pre-existing build or legacy shelter takes priority over new scenery.
  if (!sites.some(st=>Math.abs(st.x-rx)<24 && Math.abs(st.z-rz)<24 &&
      boxesOverlap(rx,rz,ra,[rw,rd],st.x,st.z,st.rot,footprint(st.bp),.6)) &&
      !shelters.value.some(([sx,sz])=>Math.hypot(sx-rx,sz-rz)<6)) {
    rack=makeFishingRack(surfaceHeight,hasRod.value,wonders.puff);
    pennant=riverPennant();
    rack.root.add(pennant.cloth);
    troutPool=feedingRun(riverFish("Truita"),waterSurfaceAt);
    wonders.group.add(rack.root,troutPool.group);
    siteLights.add(rack.light);
  }
  const cacheSite=cacheLocation(({x,z,rot}) => sites.some(st =>
    Math.abs(st.x-x)<16 && Math.abs(st.z-z)<16 &&
    boxesOverlap(x,z,rot,[.94,.83],st.x,st.z,st.rot,footprint(st.bp),.08)));
  coffer=makeCoffer(surfaceHeight(cacheSite.x,cacheSite.z),keepOpened,cacheSite,wonders.puff);
  wonders.group.add(coffer.group);
  wonders.solids.push([cacheSite.x,cacheSite.z,.69,1.08]);
  scene.add(wonders.group);
  world.solids.push(...wonders.solids);
  fixedSolids = world.solids.map((o) => ({ x: o[0], z: o[1], r: o[2] })); // articles must also clear the old stone walls
  if (rack) world.solids.push(...rack.solids);
  world.setStates(placeState.value);
  indexSolids();
  prepareMapBackdrop();
  chart.visit(player.x, player.z);
  chart.clouds();
  prepareLight();
  prepareFruitBushes();
  sunPatch = sunflowerPatch(placeById["fonaments/1"]!.pos,heightAt);
  sunPatch.update(plots);
  scene.add(sunPatch.mesh);
  irises = riverIris();
  gardenSpray = wateringArc();
  scene.add(irises.mesh,irises.flax,gardenSpray.mesh);
  butterflies = berryWings();
  scene.add(butterflies.mesh);
  refillPickups(true);
  prepareTrees();
  for (const [x, z] of shelters.value) addShelter(x, z);
  if (!wardrobe.value.some(p=>p.zone===look.weave)) delete look.weave;
  if (!availableHats.value.some(h => h.id === look.hat)) delete look.hat;
  rebuildCharacter();
  // Build once the PBR materials exist, including on a cold first visit.
  styleQueued = prepareWorld(textures).then(() => {
    if (!renderer) return;
    if(wonders)setUpSignals(wonders);
    restoreSites();
    if (restoreBridge) for (const [site, deck] of bridges) {
      if (site.owner || site.id !== restoreBridge) continue;
      const floor = bridgeFloor(deck, player.x, player.z, Infinity);
      if (Number.isFinite(floor)) player.y = Math.max(floor, surfaceHeight(player.x,player.z));
      break;
    }
    setupRaces(); restorePenned();
    const materials = buildMaterials();
    if (house) {
      const bed = roomBed(materials.planks, INTERIOR.scale);
      bed.position.set((INTERIOR_BED.x-INTERIOR.x)/INTERIOR.scale, 0, (INTERIOR_BED.z-INTERIOR.z)/INTERIOR.scale);
      house.group.add(bed);
      lightRoom = dressRoom(house.group, materials);
      lightRoom(sky.sun, sky.dusk, cloudCover, quality.bloom);
    }
    farm = makeFarmstead(placeById["fonaments/0"]!.pos, materials);
    scene.add(farm.root);
    farm.root.traverse(o => { if (o instanceof THREE.PointLight) siteLights.add(o); });
    farm.update(valley, time, reduced || calm.value, player.x, player.z, sky.sun);
    if (occlusion.depth) {
      const yard = farm.yard, fixed: THREE.Mesh[] = [];
      yard.traverseVisible(o => { if (o instanceof THREE.Mesh) fixed.push(o); });
      occlusion.depth.addBuildings(fixed, () => !!yard.parent?.visible && yard.visible);
    }
  }); // with the realistic textures already loaded
  spawnFauna();
  onResize();

  gamepads = gamepadInput(window);
  window.addEventListener("resize", onResize);
  window.addEventListener("keydown", onKey);
  window.addEventListener("keyup", onKey);
  window.addEventListener("pagehide", saveOnLeave);
  window.addEventListener("blur", releaseKeys); // a key held when the window loses focus never sends its release
  document.addEventListener("visibilitychange", releaseKeys);
  window.addEventListener("pointermove", onPointerMove);
  canvasEl.value!.addEventListener("wheel", onWheel, { passive: false });
  if (!created.value) editor.value = true;
  if (!index.value?.articles.length) void refreshIndex();
  indexTimer = setInterval(checkCalendar, 60_000);
  document.addEventListener("visibilitychange", checkCalendar);
  if (import.meta.dev) (window as unknown as Record<string, unknown>).__game = {
    challenges:{flight:()=>({circuit,target:relay?.kind==="flight"?relay.target:0,ms:flightBest.value}),stage,journal,competition,cupInvite,startCup,joinCup,tickCup,leaveTrial,canFish,canRelay,startRelay,runChase,hasRod,stopFishing},
    // scripts/game-previews.mjs runs these factories in an isolated dev session.
    previews: { THREE, pickup: pickupMesh, items: ["branch", "stone", "trunk", ...ALL_FOODS], plans: BLUEPRINTS.map(b => b.id) },
    siteLights, houseTrees: () => [...houseTrees], missingTrees, shadeLift, place: { at: () => ({ ...placeAt, snapped: snapped.value, why: placeWhy.value, dist: placeDist }), push: pushPlacing, snap: snapOn, near: () => doneNear.value && doneNear.value.bp, move: () => doneNear.value && moveSite(doneNear.value), undo: () => doneNear.value && undoSite(doneNear.value), footprint, cancel: cancelPlace, mats: () => ({ b: branches.value, s: stones.value, l: logs.value }) }, bedState: () => ({ bedKey, together: together.value, sleeping: sleeping.value, nest: character!.nest }), devLook: (o: Partial<typeof look>) => { Object.assign(look, o); rebuildCharacter(); }, armRace, feedNow: () => feedAnim && { t: feedAnim.t, eaten: feedAnim.eaten }, devAnimal: (species: Species, x: number, z: number, rot = 0) => { const an = buildAnimal(species); an.group.position.set(x, heightAt(x, z), z); an.group.rotation.y = rot; scene.add(an.group); return an; }, places: () => PLACES, markers: () => MARKERS, worldPaths, stationList: () => stations, devPut: (bp: BlueprintId, x: number, z: number, rot = 0) => { const st: Site = { id: `dev${sites.length}`, bp, x, z, rot, built: 0, s: null, solids: [], fire: null, owner: 1 }; st.s = buildStructure(bp, buildMaterials()); st.built = st.s.pieces.length; sites.push(st); addSite(st, st.s); }, rollNow: () => roll && { v: Math.hypot(roll.vx, roll.vz), charge: roll.charge, grounded: player.grounded }, lines: () => speedLines.value, courses, hit: (x: number, z: number) => { const [a, b] = resolveCollision(x, z); return Math.hypot(a - x, b - z) > 0.01; }, woodedAt, waterSurfaceAt, pathDistance, raceNow: () => race && { next: race.next, penalty: race.penalty, missed: race.missed, t: time - race.t0, v: roll ? Math.hypot(roll.vx, roll.vz) : 0, rolling: !!roll }, sleep, fauna, pantry, gl: () => renderer, quality: (n: number) => governor?.set(n), tire: (n: number) => { bodyEnergy.value = n; }, hour: (h?: number) => { if (typeof h === "number") gameHour = h; return gameHour; }, night: () => night, surfing: () => surf && { v: surf.v, u: surf.u, deck: surfDeck }, snow: (n: number | null) => { forcedSnow = n; return groundLook.snowCover.value; }, network, startHide, callGroupRace, hideView, raceView, hideState: () => hide && { found: [...hide.found], hiders: hide.hiders.size }, groupState: () => group && { racers: [...group.racers.entries()], wait: Math.round(group.startAt - performance.now()) }, stations, diveBest, flocks: () => FLOCKS.map((_, k) => fauna.filter((f) => f.flock === k).map((f) => [Math.round(f.x), Math.round(f.z), f.pen || ""])), skip: { rings:()=>skipRing, room:skipRoom, last: () => skipLast, start: skipStart, release: skipRelease, charge: skipCharge, best: skipBest, can: canSkip, stones: flyingStones }, finds: () => finds, found, sites, give: (n: number) => { branches.value += n; stones.value += n; logs.value += n; }, startPlacing, confirmPlace, placeWhy, canPen, usePen, canRace, startRoll, refreshSite, ownCourses, raceBest, turnPlace: (a: number) => { placeTurnGoal = a; placeAt.turn = a; }, water: waterSurfaceAt, level: () => governor?.level(), loading, stick, setQuality, scene: () => scene, camera: () => camera, heightAt, waitForTrain, trainArrives, openStationChoice, pickStation, ride: () => ride, train: () => train, state: () => ({ fainting: !!fainting, spin: airJump.spin, roll: !!roll, energy: bodyEnergy.value, health: health.value, body: bodyEnergy.value, asleep: sleeping.value, dazed: dazed.value, crash: !!crash, vis: character?.group.visible }), canStation, feedAnimal, mountOrDismount, canFeed, canMount, pets, player, enter: (id: string) => enter(placeById[id]!), forest: () => realForest, pp: () => postProcess, faint: () => { health.value = 0; }, cam: (az: number, inc: number, d: number) => { azimuth = az; tilt = inc; camDistance = d; }, torch: () => lightTorch(true), drop: (kind: PickupType) => newPickup(kind, player.x + Math.sin(player.dir) * 1.2, player.z + Math.cos(player.dir) * 1.2), fish: { cast: castLine, key: fishKey, state: () => fishing, view: fishView, spot: fishingSpot }, build: { structure: (id: BlueprintId) => buildStructure(id, buildMaterials()), renderer: () => renderer, sites, startPlacing, confirmPlace, placeWhy, buildLine, siteNear, working, give: (b: number, st: number, l: number) => { branches.value += b; stones.value += st; logs.value += l; }, learn: (ids: string[]) => { completed.value = new Set([...completed.value, ...ids]); }, nodes }, surf: { start: startSurf, stop: stopSurf, state: () => surf, canSurf, fishLeap, obstacles: riverObstacles, nextObstacle: (t: number) => { nextObstacle = t; }, jump: () => { jumpRequested = true; } }, roll: { start: startRoll, stop: stopRoll, state: () => roll }, shelter: addShelter, axe: { surfaceHeight, hold: (on: boolean) => { chopping.value = on; }, trees: () => worldTrees, near: () => nearestTree, progress: chopProgress, fallings, pickups, phase: () => chopPhase }, race: { courses, arm: armRace, end: endRace, state: () => race, view: raceView, best: raceBest }, sky: (h?: number) => { skyHour = h; updateSky(true); return sky; }, weather: (w: Weather | null) => { weather = w; updateSky(true); } };
  raf = requestAnimationFrame(loop);
  void openGame();
});

watch(placeState, (e) => world?.setStates(e));
watch(() => dialogOpen.value || choosingStation.value || safeOpen.value || editor.value, (open) => { if (open) releaseMouse(); });
watch(valleySound, (z) => { if (sound.value) soundModule?.setLayers(z); });
watch(calm, () => saveGame());
watch(completed, () => { if (scene) for (const st of sites) if (st.s) refreshSite(st); });

let contextLost = false;
function loseGraphics() {
  contextLost = true;
  fitting?.dispose(); fitting=undefined;
  // Release the old context's dispose listeners before Three installs a
  // new renderer state. Otherwise unloading a terrain tile later tries to
  // delete buffers and vertex arrays belonging to the previous context.
  const geometry = new Set<THREE.BufferGeometry>();
  scene.traverse(o => {
    if (o instanceof THREE.InstancedMesh) releaseInstanceBuffers(o);
    const mesh = o as THREE.Mesh;
    if (mesh.geometry) geometry.add(mesh.geometry);
    if (o instanceof THREE.DirectionalLight || o instanceof THREE.PointLight || o instanceof THREE.SpotLight) {
      o.shadow.map?.dispose();
    }
  });
  for (const g of geometry) g.dispose();
  scene.environment?.dispose();
  waterMirror?.releaseTarget();
  occlusion.depth?.releaseTarget();
  postProcess?.releaseTargets();
}

function restoreGraphics() {
  if (!renderer) return;
  const wasPacked = graphics.value === "compact";
  checkSceneColor();
  if (wasPacked && !canPackHDR.value && governor) setQuality(governor.level());
  renderer.shadowMap.needsUpdate = true;
  outsideLight = null;
  contextLost = false;
}

function saveOnLeave() {
  saveZoom();
  if (!loading.value && !fainting && !ride && !movingFrom && !editor.value) saveGame();
}

onBeforeUnmount(() => {
  resetRoof();
  for (const roof of cutaways.values()) roof.dispose();
  cutaways.clear();
  saveOnLeave();
  window.removeEventListener("pagehide", saveOnLeave);
  clearInterval(indexTimer);
  document.removeEventListener("visibilitychange", checkCalendar);
  fitting?.dispose();
  mast?.dispose();homePennants?.dispose();
  lookoutKite?.dispose();
  for(const {art} of flying.values())art.dispose();
  flying.clear();
  finds?.dispose();
  placeStruct?.dispose();
  for (const site of sites) site.s?.dispose();
  bridgeGuide?.geometry.dispose();
  bridgeGuide?.material.dispose();
  plotRings?.geometry.dispose();
  plotRings?.material.dispose();
  plotRings?.dispose();
  plotGuide?.geometry.dispose();
  plotGuide?.material.dispose();
  roomGuide?.geometry.dispose();
  for(const stack of bankStones)stack.geometry.dispose();
  skipRing?.dispose();
  skipRing?.geometry.dispose();
  skipRing?.material.dispose();
  roomGuide?.material.dispose();
  books?.geometry.dispose();
  leaveTrial();
  network.leave();
  endRace();
  for (const {gates, flags} of courseScenery.values()) {
    for (const gate of gates) {
      gate.group.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      gate.cloth.map?.dispose();
      gate.cloth.dispose();
    }
    flags?.traverse(o => {
      if (!(o instanceof THREE.InstancedMesh)) return;
      o.dispose();
      o.geometry.dispose();
      // The posts borrow their timber from the building catalogue.
      if (o.material !== buildMaterials().wood) o.material.dispose();
    });
  }
  courseScenery.clear();
  cancelAnimationFrame(raf);
  gardenSpray?.dispose();
  sunPatch?.dispose();
  irises?.dispose();
  flightArt?.dispose();
  swarm?.dispose();
  comb?.geometry.dispose();
  butterflies?.dispose();
  schools?.dispose();
  gamepads?.dispose();
  window.removeEventListener("resize", onResize);
  window.removeEventListener("keydown", onKey);
  window.removeEventListener("keyup", onKey);
  window.removeEventListener("blur", releaseKeys);
  document.removeEventListener("visibilitychange", releaseKeys);
  releaseMouse();
  window.removeEventListener("pointermove", onPointerMove);
  soundModule?.mute(true);
  looseWood.dispose();
  realForest?.dispose();
  forestFloor?.dispose();
  rtDoor?.dispose();
  rtWindow?.dispose();
  renderer?.domElement.removeEventListener("webglcontextlost", loseGraphics);
  renderer?.domElement.removeEventListener("webglcontextrestored", restoreGraphics);
  occlusion.depth?.dispose();
  waterMirror?.dispose();
  scene?.environment?.dispose();
  warmup?.dispose();
  postProcess?.dispose();
  renderer?.dispose();
  renderer = null;
});
</script>

<style scoped>
/* Game UI: dark forest glass, light text and a single golden accent for the main action.
   Every window (backpack, menu, map, controls, places, character) shares this system. */
.game {
  /* A single backdrop blur over the moving canvas can hold up the whole
     frame. Give the HUD its own light and contrast, including action prompts. */
  --glass: linear-gradient(155deg, rgb(31 42 35 / .96), rgb(13 23 19 / .94));
  --glass-strong: rgb(13 26 24 / .97);
  --edge: rgb(236 230 210 / 0.16);
  --text: #f1ede4;
  --muted: #bdb9ab;
  --accent: #f2c679;
  --accent-text: #1c1a10;
  --slot: rgb(255 255 255 / 0.06);
  --focus: #f3d77a;
  position: fixed;
  inset: 0;
  overflow: hidden;
  background: #bcd8ee;
  color: var(--text);
  font-family: var(--font-sans, system-ui, sans-serif);
}
.game__canvas { position: absolute; inset: 0; width: 100%; height: 100%; display: block; touch-action: none; transition: filter 0.6s; }
.game__canvas--place { cursor: crosshair; }
.game__canvas--preview { cursor: grab; }
.game__canvas--preview:active { cursor: grabbing; }
.game--calm .game__canvas { transition: none; }
.game kbd {
  display: inline-grid; place-items: center; min-width: 1.35rem; height: 1.35rem; padding: 0 0.3rem;
  border-radius: 0.35rem; border: 1px solid var(--edge); background: rgb(255 255 255 / 0.1);
  font: 600 0.72rem/1 var(--font-sans, system-ui, sans-serif); color: var(--muted);
}

/* ---------- status (top left): no box, straight over the landscape ---------- */
.game__status {
  position: absolute; top: 0.9rem; left: 1rem; width: min(16rem, calc(100vw - 7rem)); font-size: 1rem;
  color: #fff; text-shadow: 0 1px 3px rgb(0 0 0 / 0.65); pointer-events: none;
}
.game__status .game__line { margin: 0.3rem 0 0; font-size: 0.95rem; }
.game__run {
  pointer-events: auto; display: flex; align-items: center; justify-content: center; gap: .45rem; width: 100%; margin-top: .45rem;
  min-height: 2.2rem; background: var(--slot); color: var(--text); border: 1px solid var(--edge); border-radius: .6rem;
  font: inherit; font-size: .86rem; font-weight: 650; cursor: pointer; touch-action: manipulation;
}
.game__run.is-active { color: var(--accent-text); border-color: var(--accent); background: var(--accent); }
.game__run:disabled { opacity: .6; cursor: default; }
.game--touch .game__run { min-height: 2.75rem; }
.game__new-scarf, .game__swatch { display:inline-grid; place-items:center; min-height:44px; padding:0; border:none; background:none; cursor:pointer; position:relative; pointer-events:auto; }
.game__new-scarf { min-width: 44px; }
.game__new-scarf img,.game__swatch img { border-radius:4px; outline:1px solid #ffffff3d; box-shadow:0 2px 6px #0005; }
.game__swatch input { position:absolute; inset:0; margin:0; width:100%; height:100%; cursor:pointer; opacity:0; }
.game__new-scarf[aria-pressed=true] svg, .game__new-scarf[aria-pressed=true] img, .game__swatch input:checked + img { outline:2px solid #ffda92; outline-offset:2px; }
.game__new-scarf:focus-visible, .game__swatch:focus-within { outline:2px solid #fff; outline-offset:2px; border-radius:6px; }
.game__patterns legend span { color:var(--ink,#fff7df); font-weight:400; }
.game__status .game__trip-reward { align-items:center; gap:.4rem; margin: .35rem 0 0; color: #ffe4ad; }
.game__region { font-weight: 700; margin: 0 0 0.3rem !important; }
.game__energy { display: flex; align-items: center; gap: 0.5rem; font-size: 0.95rem; }
.game__energy > span:first-child { width: 7.2rem; }
.game__energy + .game__energy { margin-top: 0.35rem; }
.game__bar { flex: 1; height: 0.42rem; border-radius: 1rem; overflow: hidden; background: rgb(0 0 0 / 0.35); box-shadow: 0 0 0 1px rgb(255 255 255 / 0.35); }
.game__bar span { display: block; height: 100%; background: #d98a2b; border-radius: 1rem; transition: width 0.4s; }
.game__bar span.low { background: #c4553a; }
.game__bar span.body { background: #5fa06b; }
.game__bar span.body.low { background: #c4553a; }

/* ---------- tools (top right) ---------- */
.game__tools { position: absolute; top: 0.9rem; right: 1rem; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.45rem; z-index: 6; max-width: calc(100vw - 2rem); }
.game__tool {
  display: inline-flex; align-items: center; gap: 0.5rem; min-height: 2.75rem; padding: 0 0.95rem;
  border-radius: 0.9rem; border: 1px solid var(--edge); background: var(--glass); color: var(--text);
  font: 600 0.92rem/1 var(--font-sans, system-ui, sans-serif); cursor: pointer;
  box-shadow: inset 0 1px 0 rgb(255 246 216 / .06), 0 6px 22px rgb(0 0 0 / 0.22);
}
.game__tool:hover { background: var(--glass-strong); }
.game__tool[aria-expanded="true"] { border-color: var(--accent); }
.game__exit { background: var(--accent); border-color: var(--accent); color: var(--accent-text); text-decoration: none; }
.game__exit:hover { background: var(--accent); filter: brightness(1.08); }

/* ---------- windows ---------- */
.game__window {
  background: var(--glass); color: var(--text); border: 1px solid var(--edge); border-radius: 1.1rem;
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
}
.game__window h2 { margin: 0; font-size: 1.25rem; font-weight: 800; letter-spacing: -0.01em; color: var(--text); }
.game__window h3 { margin: 1.1rem 0 0.55rem; font-size: 0.95rem; font-weight: 700; color: var(--muted); }
.game__window-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.game__close {
  display: inline-flex; align-items: center; gap: 0.45rem; min-height: 2.75rem; padding: 0 0.6rem 0 0.8rem;
  border-radius: 0.7rem; border: 1px solid var(--edge); background: transparent; color: var(--muted);
  font: 600 0.85rem/1 var(--font-sans, system-ui, sans-serif); cursor: pointer;
}
.game__close:hover { color: var(--text); }
.game__note { margin: 0.6rem 0 0; font-size: 0.86rem; color: var(--muted); line-height: 1.45; }
.game__new { margin: 0.8rem 0 0.2rem; padding: 0.65rem 0.8rem; border: 1px solid rgba(233, 160, 74, 0.5); border-radius: 10px; background: rgba(233, 160, 74, 0.16); font-size: 0.9rem; line-height: 1.4; }
.game__value { margin-left: auto; font-size: 0.82rem; font-weight: 500; color: var(--muted); }

/* drop-down menu */
.game__menu-box { position: absolute; top: calc(100% + 0.45rem); right: 0; width: 16rem; padding: 0.4rem; display: grid; gap: 0.15rem; }
.game__stations { width: min(26rem, 92vw); }
.game__stations-note { margin: 0.35rem 0 0.8rem; color: var(--muted); font-size: 0.9rem; }
.game__stations-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.15rem; max-height: 60vh; overflow: auto; }
.game__stations-list .game__menu-row { width: 100%; }
.game__stations-list .game__menu-row.is-picked { background: var(--control, rgba(127, 127, 127, 0.16)); }
.game__stations-list kbd { margin-left: 0.5rem; }
.game__stations-list .game__menu-row > span:first-child { flex: 1; text-align: left; }
.game__stations .game__close { white-space: nowrap; }
.game__menu-row {
  display: flex; align-items: center; gap: 0.6rem; min-height: 2.75rem; padding: 0 0.75rem; border-radius: 0.7rem;
  border: 0; background: transparent; color: var(--text); font: 600 0.92rem/1.2 var(--font-sans, system-ui, sans-serif);
  text-align: left; text-decoration: none; cursor: pointer;
}
.game__menu-row:hover { background: rgb(255 255 255 / 0.08); }
.game__menu-row kbd { margin-left: auto; }
.game__menu-row[aria-pressed="true"] .game__value { color: var(--accent); }

/* layer that covers the game behind a window */
.game__overlay { position: absolute; inset: 0; z-index: 20; background: rgb(8 12 10 / 0.5); display: grid; place-items: center; padding: 1rem; }
.game__move-room { margin-top: .75rem; width: 100%; justify-content: center; }
.game__rearrange { touch-action: none; background: rgb(8 12 10 / .12); align-items: end; }
.game__rearrange .game__window { padding: .6rem .9rem; max-width: 100%; width: auto; }
.game__rearrange h2 { font-size: 1rem; }
.game__move-target { position: absolute; transform: translate(-50%, -50%); width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; color: var(--accent); background: #14251feb; border: 2px solid currentColor; box-shadow: 0 2px 6px #0007; cursor: grab; }
.game__move-target svg { width: 22px; }
.game__move-target:is(:hover, :focus-visible) { color: var(--accent-text); background: var(--accent); outline: 2px solid white; outline-offset: 2px; z-index: 1; }
.game__overlay--side { place-items: stretch end; background: linear-gradient(to left, rgb(8 12 10 / 0.55), rgb(8 12 10 / 0.1) 60%); }

/* friends */
.game__friends { width: min(26rem, calc(100vw - 2rem)); padding: 1.1rem 1.2rem 1.3rem; }
.game__code { margin: 0.6rem 0 0; font-size: 2.4rem; font-weight: 800; letter-spacing: 0.18em; color: var(--accent); }
.game__error { margin: 0.8rem 0 0; padding: 0.7rem 0.85rem; border-radius: 0.7rem; background: rgb(196 85 58 / 0.18); border: 1px solid rgb(196 85 58 / 0.5); font-size: 0.88rem; line-height: 1.4; }
.game__field--code { margin: 0; flex: 1; }
.game__field--code input { text-transform: uppercase; letter-spacing: 0.15em; font-weight: 700; }
.game__friends form { align-items: flex-end; }

/* backpack */
.game__backpack { width: min(27rem, calc(100vw - 2rem)); max-height: calc(100vh - 2rem); overflow: auto; padding: 1.1rem 1.2rem 1.3rem; align-self: center; }
.game__build { width: min(46rem, calc(100vw - 2rem)); max-height: calc(100vh - 2rem); overflow: auto; padding: 1.1rem 1.2rem 1.3rem; align-self: center; }
.game__build-bar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 0.6rem 1rem; margin-top: 0.8rem; }
.game__tabs { flex-wrap:wrap; display: flex; gap: 0.3rem; padding: 0.25rem; border-radius: 0.8rem; background: rgb(0 0 0 / 0.25); }
.game__tabs button { min-height: 2.4rem; padding: 0 0.95rem; border: 0; border-radius: 0.6rem; background: none; color: var(--muted); font: 700 0.92rem/1 var(--font-sans, system-ui, sans-serif); cursor: pointer; }
.game__tabs button[aria-selected="true"] { background: rgb(255 255 255 / 0.1); color: var(--text); }
@media (max-width: 470px) {
  .game__tabs { display: grid; width: 100%; grid-template-columns: auto auto auto auto; gap: .1rem; }
  .game__tabs button { min-height: 44px; padding: 0 .25rem; font-size: .88rem; }
}
@media (max-width: 350px) {
  .game__tabs { grid-template-columns: 1fr 1fr; }
}
.game__carry { display: flex; align-items: center; gap: 0.8rem; margin: 0; font-size: 0.9rem; color: var(--muted); }
.game__carry b { color: var(--text); font-weight: 800; }
.game__mat { display: inline-flex; align-items: center; gap: 0.2rem; }
.game__mat svg { width: 1.45rem; height: 1.45rem; }
.game__defs { position: absolute; }
.game__btn--primary kbd { background: rgb(0 0 0 / 0.15); color: inherit; }
.game__mat--short { color: #e8957a; }
.game__plans-grid { list-style: none; margin: 0.8rem 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(12.5rem, 1fr)); gap: 0.65rem; }
.game__plan-card { position: relative; width: 100%; display: flex; flex-direction: column; gap: 0.3rem; padding: 0.45rem 0.45rem 0.6rem; border-radius: 0.9rem; border: 1px solid transparent; background: rgb(255 255 255 / 0.05); color: var(--text); text-align: left; font: inherit; cursor: pointer; }
.game__plan-card:hover { background: rgb(255 255 255 / 0.09); }
.game__plan-card[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); background: rgb(220 184 76 / 0.08); }
.game__plan-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.game__plan-pic { aspect-ratio: 4 / 3; border-radius: 0.6rem; overflow: hidden; display: grid; place-items: center; background: radial-gradient(ellipse at 50% 78%, #6b6a4a 0%, #3d4434 45%, #1f2a22 100%); }
.game__plan-pic img { width:100%; height:100%; object-fit:contain; filter:drop-shadow(0 .55rem .36rem #050b0999); }
.game__plan-card .game__plan-pic { background:radial-gradient(ellipse at 50% 77%,#86745755,transparent 58%),linear-gradient(150deg,#39473f,#202d28); }
.game__plan-card--locked .game__plan-pic img { filter: grayscale(0.85) brightness(0.75); opacity: 0.8; }
.game__plan-tag { position: absolute; top: 0.85rem; left: 0.85rem; max-width: calc(100% - 1.7rem); padding: 0.28rem 0.5rem; border-radius: 0.5rem; background: var(--accent); color: var(--accent-text); font-size: 0.78rem; font-weight: 700; }
.game__plan-name { margin: 0.2rem 0.2rem 0; font-size: 0.95rem; font-weight: 800; }
.game__plan-cost { display: flex; flex-wrap: wrap; gap: 0.55rem; margin: 0 0.2rem; font-size: 0.85rem; font-weight: 700; }
.game__plan-detail { display: flex; gap: 1rem; align-items: center; justify-content: space-between; margin-top: 0.9rem; padding-top: 0.85rem; border-top: 1px solid var(--edge); }
.game__plan-detail h3 { margin: 0 0 0.25rem; font-size: 1.1rem; font-weight: 800; }
.game__plan-detail p { margin: 0.15rem 0 0; font-size: 0.9rem; line-height: 1.45; color: var(--muted); }
.game__plan-detail .game__plan-lock { color: var(--accent); }
.game__plan-need b { color: #e8957a; }
.game__plan-detail .game__btn { flex: none; }
.game__slots { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(5.6rem, 1fr)); gap: 0.5rem; }
.game__slot {
  position: relative; width: 100%; display: grid; justify-items: center; gap: 0.2rem; padding: 0.45rem 0.35rem 0.55rem;
  border-radius: 0.85rem; border: 1px solid var(--edge); background: var(--slot); color: var(--text); cursor: pointer;
  font: 600 0.78rem/1.2 var(--font-sans, system-ui, sans-serif);
}
.game__slot:hover { background: rgb(255 255 255 / 0.1); }
.game__slot[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 0 0 1px var(--accent); }
.game__slot img { width: 4rem; height: 4rem; object-fit: contain; filter: drop-shadow(0 4px 6px rgb(0 0 0 / 0.35)); }
.game__slot-name { text-align: center; }
.game__quantity {
  position: absolute; top: 0.35rem; right: 0.4rem; min-width: 1.5rem; height: 1.5rem; padding: 0 0.35rem; border-radius: 1rem;
  display: grid; place-items: center; background: var(--accent); color: var(--accent-text); font-size: 0.78rem; font-weight: 800;
}
.game__slot--empty img { filter: grayscale(1) opacity(0.35); }
.game__slot--empty .game__slot-name { color: var(--muted); }
.game__slot--empty .game__quantity { background: rgb(255 255 255 / 0.12); color: var(--muted); }
.game__detail { display: flex; gap: 0.9rem; align-items: flex-start; margin-top: 0.8rem; padding: 0.8rem; border-radius: 0.9rem; background: rgb(255 255 255 / 0.06); }
.game__detail img { width: 5.5rem; height: 5.5rem; flex: none; object-fit: contain; }
.game__detail-name { margin: 0 0 0.3rem; font-weight: 800; font-size: 1.05rem; }
.game__detail-name span { margin-left: 0.3rem; color: var(--accent); }
.game__detail-line { margin: 0.15rem 0 0; font-size: 0.88rem; color: var(--muted); line-height: 1.4; }
.game__climb { touch-action: none; user-select: none; }
.game__bag-tabs { display:flex; gap:.3rem; padding:.25rem; margin:.9rem 0; border-radius:.8rem; background:var(--slot); }
.game__bag-tabs button { flex:auto; padding:.7rem .45rem; color:var(--muted); font:inherit; font-size:.88rem; font-weight:650; border:0; border-radius:.6rem; background:none; cursor:pointer; }
.game__bag-tabs [aria-pressed=true] { color:var(--accent-text); background:var(--accent); }
.game--touch .game__tools .game__animals { padding:0 .6rem; }
.game--touch .game__context .game__status { max-width:calc(100vw - 12.5rem); }
.game__pets.game__companions { margin-top: .9rem; gap: .65rem; }
.game__pets.game__companions li { display: grid; grid-template-columns: minmax(0,1fr); gap: .28rem; padding: .8rem; border: 1px solid var(--edge); }
.game__pets.game__companions .is-following { border-color: var(--accent); }
.game__pet-heading { display: flex; align-items: baseline; justify-content: space-between; gap: .5rem; }
.game__pet-heading strong { font-size: 1.04rem; overflow-wrap: anywhere; }
.game__pet-heading span { flex: none; color: var(--muted); font-size: .79rem; }
.is-following .game__pet-heading span { color: var(--accent); }
.game__companions small { font-size: .84rem; line-height: 1.4; font-weight: 400; color: var(--muted); }
.game__companions li > .game__btn { white-space: normal; overflow-wrap: anywhere; justify-content: center; margin-top: .35rem; }
.game__companions .game__track { color: var(--accent); }
.game__pet-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .5rem; margin-top: .42rem; }
.game__pet-actions input { grid-column: 1 / -1; min-width: 0; padding: .6rem; font: inherit; font-size: 1rem; color: inherit; border: 1px solid var(--muted); background: #101914; border-radius: .6rem; }
.game__pet-actions .game__btn { justify-content: center; min-width: 0; padding: .45rem .25rem; font-size: .87rem; line-height: 1.17; white-space: normal; overflow-wrap: anywhere; }
.game__pets { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.35rem; }
.game__topic { border-radius: 0.8rem; background: var(--slot); margin-top: 0.45rem; }
.game__topic > summary { display: grid; grid-template-columns: auto 1fr auto; align-items: center; gap: 0.35rem 0.6rem; min-height: 2.75rem; padding: 0.55rem 0.8rem; cursor: pointer; list-style: none; font-weight: 600; font-size: 0.92rem; }
.game__topic > summary::-webkit-details-marker { display: none; }
.game__topic > summary:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; border-radius: 0.8rem; }
.game__topic > summary .game__bar { grid-column: 1 / -1; height: 0.35rem; }
.game__topic-dot { width: 0.8rem; height: 0.8rem; border-radius: 50%; }
.game__topic[open] { padding-bottom: 0.6rem; }
.game__topic > .game__levels, .game__topic > .game__note { margin: 0.2rem 0.6rem 0; }
.game__topic > .game__levels li { background: color-mix(in srgb, var(--slot) 55%, transparent); border-color: color-mix(in srgb, currentColor 14%, transparent); }
.game__pets li { display: flex; align-items: center; gap: 0.6rem; min-height: 2.6rem; padding: 0 0.8rem; border-radius: 0.7rem; background: var(--slot); font-weight: 600; font-size: 0.92rem; }

/* ---------- buttons ---------- */
.game__btn {
  min-height: 2.75rem; padding: 0 1rem; border-radius: 0.8rem; border: 1px solid var(--edge);
  background: rgb(255 255 255 / 0.08); color: var(--text); font: 600 0.9rem/1.2 var(--font-sans, system-ui, sans-serif);
  cursor: pointer; display: inline-flex; align-items: center; gap: 0.5rem; text-decoration: none;
}
.game__btn:hover { background: rgb(255 255 255 / 0.14); }
.game__btn[aria-pressed="true"] { background: var(--text); color: #16201a; }
.game__btn--primary { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.game__btn--primary:hover { background: #e6c45c; }
.game__btn:disabled { opacity: 0.5; cursor: not-allowed; }
.game :is(.game__btn, .game__tool, .game__close, .game__menu-row, .game__slot, .game__goto select, .game__field input):focus-visible,
.game__chip input:focus-visible + span, .game__color input:focus-visible + span { outline: 3px solid var(--focus); outline-offset: 2px; }
.game__row { display: flex; flex-wrap: wrap; gap: 0.45rem; align-items: center; margin-top: 0.55rem; }
.game__line { margin: 0.45rem 0 0; font-size: 0.9rem; }
.game__help { margin: 0.6rem 0 0; font-size: 0.84rem; color: var(--muted); line-height: 1.45; }

/* ---------- actions (bottom centre) ---------- */
.game__hud { position: absolute; }
.game__hud--actions {
  left: 50%; transform: translateX(-50%); bottom: 1.25rem; max-width: calc(100vw - 16rem); padding: 0.6rem 0.75rem; text-align: center;
  background: var(--glass); border: 1px solid var(--edge); border-radius: 1rem; box-shadow: 0 10px 30px rgb(0 0 0 / 0.28);
}
.game__hud--actions .game__line { margin: 0 0 0.45rem; color: var(--muted); }
.game__hud--actions .game__row { justify-content: center; margin: 0; }
.game__flag-swatches { display:flex; flex-wrap:wrap; justify-content:center; gap:0 .45rem; max-width:18rem; margin:0 auto .35rem; }
.game__flag-swatches button { min-width:44px; }
.game__flags .game__row { gap:.45rem; }
.game__oven { position: relative; min-width: 10rem; }
.game__oven.game__btn:disabled:has(.game__oven-track) { opacity: 1; }
.game__oven.game__oven--ready { background: #ffe198; box-shadow: 0 0 0 3px #fff3cc; }
.game__oven-track { position: absolute; inset: auto .65rem .28rem; height: .33rem; border-radius: 1rem; background: #534631; }
.game__oven-track span { position: absolute; inset-block: 0; background: #ffba22; outline: 1px solid #644009; }
.game__oven-track i { position: absolute; top: -.17rem; width: .22rem; height: .67rem; border-radius: 1rem; background: white; box-shadow: 0 0 0 1px #442c11; }
.game__chop { position: relative; overflow: hidden; }
.game__chop-progress { position: absolute; inset: 0 auto 0 0; background: rgb(255 255 255 / 0.3); pointer-events: none; }
.game__chop-text { position: relative; }

/* ---------- race clock (top centre) ---------- */
.game__race {
  left: 50%; transform: translateX(-50%); top: 4.4rem; min-width: 12rem; padding: 0.55rem 1rem 0.6rem; text-align: center;
  background: var(--glass); border: 1px solid var(--edge); border-radius: 1rem; box-shadow: 0 10px 30px rgb(0 0 0 / 0.28);
}
.game__race p { margin: 0; }
.game__fish { top: auto; bottom: 7.5rem; min-width: 17rem; }
.game__fish-bite small { display: block; font-size: 1rem; }
.game__fish-bite { font-size: 1.6rem; font-weight: 800; color: var(--accent); }
.game__fish-bar { position: relative; margin-top: 0.45rem; height: 1.35rem; border-radius: 0.5rem; background: rgb(255 255 255 / 0.1); overflow: hidden; text-align: left; }
.game__fish-bar i { position: absolute; inset: 0 auto 0 0; background: #8fbf6a; transition: width 0.1s linear; }
.game__fish-bar--danger i { background: #e0563a; }
.game__blind { position: absolute; inset: 0; z-index: 30; display: grid; place-content: center; gap: 0.5rem; text-align: center; background: #0f1512; color: var(--text); }
.game__blind p { font-size: 6rem; font-weight: 800; line-height: 1; }
.game__hide.game__hide.game__hide { top: auto; bottom: 7.5rem; z-index: 31; }
.game__hide .game__btn { margin-top: 0.5rem; }
.game__skip-button { touch-action: none; user-select: none; }

.game__skip small { color: var(--muted); }
.game__skip-title, .game__skip-run { display:flex; align-items:center; justify-content:space-between; }
.game__skip-run { padding:.28rem .12rem; }
.game__skip-run i { width:10%; height:.56rem; border:1px dashed #ffffff47; border-radius:50%; }
.game__skip-run .reachable { border:1px solid #e8eee1; }
.game__skip-run .charged { border-color:#ffce70; background:#ffce70; }
.game__skip-run .hit { border-color:#aef7e0; background:#65d5bf; box-shadow:0 0 .45rem #65d5bf66; }
.game__skip-track { position: relative; height: .85rem; border-radius: .45rem; margin: .25rem 0; background: #45554f; }
.game__skip-track i { position: absolute; inset: 0 0 0 auto; border-radius: 0 .45rem .45rem 0; background: var(--accent); }
.game__skip-track b { position: absolute; top: -.25rem; bottom: -.25rem; width: .32rem; border-radius: .25rem; background: white; box-shadow: 0 0 0 2px #12231d; transform: translateX(-50%); }
.game__fish-bar--near i { background: var(--accent); }
.game__fish-bar span { position: relative; z-index: 1; padding: 0 0.55rem; font-size: 0.78rem; font-weight: 700; line-height: 1.35rem; color: var(--text); text-shadow: 0 1px 2px rgb(0 0 0 / 0.6); }
.game__race-name { font-size: 0.85rem; color: var(--muted); }
.game__race-time { font-size: 2rem; font-weight: 800; font-variant-numeric: tabular-nums; letter-spacing: -0.01em; color: var(--text); line-height: 1.15; }
.game__race-gate { font-size: 0.88rem; color: var(--text); }
.game__race-best { margin-top: 0.15rem; font-size: 0.82rem; color: var(--accent); }

/* ---------- map and controls ---------- */
.game__minimap {
  position: absolute; right: 1rem; bottom: 1rem; width: 200px; height: 200px; border-radius: 50%;
  border: 3px solid rgb(241 237 228 / 0.9); box-shadow: 0 8px 26px rgb(0 0 0 / 0.3); cursor: pointer;
}
.game__map { position: absolute; inset: 0; z-index: 20; background: rgb(8 12 10 / 0.6); display: grid; place-items: center; padding: 1rem; }
.game__map-box {
  background: var(--glass-strong); color: var(--text); border: 1px solid var(--edge); border-radius: 1.1rem; padding: 1.1rem 1.2rem;
  max-width: calc(100vw - 2rem); max-height: calc(100vh - 2rem); overflow: auto; box-shadow: 0 18px 50px rgb(0 0 0 / 0.4);
}
.game__map-box h2 { margin: 0 0 0.7rem; font-size: 1.25rem; font-weight: 800; }
.game .game__map-box.game__atlas { width:min(1220px,calc(100vw - 2rem),calc((100dvh - 7rem)*1.294 + 20rem)); min-width:min(36rem,calc(100vw - 2rem)); padding:1rem; background:#142722; border:1px solid #536159; color:#f6f1dc; max-height:calc(100dvh - 2rem); }
.atlas-head,.atlas-progress,.atlas-controls,.atlas-key { display:flex; align-items:center; gap:.45rem; }
.atlas-head { justify-content:space-between; margin-bottom:.8rem; flex-wrap:wrap; }
.game__atlas .atlas-head h2 { font:600 1.65rem Georgia,serif; margin:0; }
.atlas-controls button,.atlas-side select { background:#233932; font:600 .85rem system-ui; color:#f2efd9; border:1px solid #44564b; border-radius:.5rem; min-height:2.5rem; min-width:2.5rem; padding:.46rem .76rem; cursor:pointer; }
.atlas-controls button:hover,.atlas-side select:hover { background:#355146; }
.atlas-controls button:disabled { opacity:.48; }
.atlas-body { display:grid; grid-template-columns:minmax(0,1fr) 16.8rem; align-items:start; gap:1.15rem; }
.atlas-side { min-width:0; padding:.5rem .3rem 0 0; }
.atlas-side select { width:100%; text-overflow:ellipsis; }
.atlas-progress { justify-content:space-between; font-size:.84rem; font-weight:650; }
.atlas-stamps { display:flex; gap:4px; margin:.6rem 0 1.1rem; }
.atlas-stamps i { flex:1; height:.22rem; background:#40564c; border-radius:1rem; }
.atlas-stamps i.visited { background:#e9c07c; }
.atlas-card { margin:1.35rem 0 .7rem; }
.atlas-card small { color:#e7c181; text-transform:uppercase; letter-spacing:.075em; font-weight:700; font-size:.72rem; }
.atlas-card h3 { font:600 1.56rem/1.12 Georgia,serif; margin:.45rem 0 .75rem; }
.atlas-card p { margin:.5rem 0; color:#e1e4d6; font-size:.92rem; line-height:1.48; }
.atlas-card .atlas-gain { padding:.8rem 0; color:#ecd1a3; border-top:1px solid #3c5044; font-weight:600; }
.atlas-card button { width:100%; margin-top:.4rem; }
.atlas-key,.atlas-hint { color:#b5c5b7; font-size:.81rem; line-height:1.4; }
.atlas-key { flex-wrap:wrap; justify-content:space-between; }
@media(max-width:850px) {
  .game .game__map-box.game__atlas { min-width:0; width:min(100%,36rem); padding:.75rem; }
  .atlas-body { grid-template-columns:minmax(0,1fr); gap:.5rem; }
  .atlas-head { gap:.45rem; }
  .atlas-controls { order:3; width:100%; }
  .atlas-controls button { flex:auto; padding:.35rem; }
  .atlas-stamps { margin:.4rem 0 .6rem; }
  .atlas-card { margin:.65rem 0; }
  .atlas-card h3 { font-size:1.25rem; margin:.32rem 0; }
  .atlas-side { padding:0; }
}
.game__map-box canvas { display: block; width: 100%; height: auto; border-radius: 0.7rem; cursor: grab; touch-action: none; }
.game__map-box canvas:active { cursor: grabbing; }
.game__map-tools { display: flex; flex-wrap: wrap; gap: 0.5rem; margin-top: 0.8rem; }
.game__goto span { white-space: nowrap; }
.game__help-box { max-width: 32rem; }
.game__controls { display: grid; grid-template-columns: auto 1fr; gap: 0.45rem 1.1rem; margin: 0.9rem 0; font-size: 0.93rem; }
.game__controls dt { font-weight: 700; color: var(--accent); }
.game__controls dd { margin: 0; color: var(--text); }
.game__goto { display: inline-flex; align-items: center; gap: 0.5rem; margin-top: 0.8rem; font-size: 0.9rem; color: var(--muted); }
.game__goto select { color: var(--text); min-height: 2.75rem; border-radius: 0.7rem; border: 1px solid var(--edge); padding: 0 0.6rem; font: inherit; background: rgb(255 255 255 / 0.08); max-width: 18rem; }
.game__goto option { color: #16201a; }

/* ---------- places ---------- */
.game__panel {
  position: absolute; right: 1rem; top: 4.5rem; bottom: 14rem; width: min(26rem, calc(100vw - 2rem)); overflow: auto;
  background: var(--glass-strong); color: var(--text); border: 1px solid var(--edge); border-radius: 1.1rem;
  padding: 1.1rem 1.2rem; box-shadow: 0 18px 50px rgb(0 0 0 / 0.35);
}
.game__panel h2 { margin: 0; padding-right: 2rem; font-size: 1.25rem; font-weight: 800; }
.game__x {
  position: absolute; top: 0.5rem; right: 0.5rem; width: 2.75rem; height: 2.75rem; border-radius: 50%;
  border: 1px solid var(--edge); background: var(--slot); color: var(--text); font-size: 1.2rem; line-height: 1; cursor: pointer;
}
.game__x:hover, .game__x:focus-visible { background: var(--glass-strong); }
.game__placeTab {
  position: absolute; right: 1rem; top: 4.5rem; display: grid; gap: 0.1rem; text-align: left; cursor: pointer;
  padding: 0.6rem 0.95rem; border-radius: 0.9rem; border: 1px solid var(--edge); color: var(--text);
  background: var(--glass); box-shadow: 0 10px 28px rgb(0 0 0 / 0.3);
}
.game__placeTab:hover, .game__placeTab:focus-visible { transform: translateY(-1px); }
.game__placeTab-name { font-weight: 800; font-size: 0.95rem; }
.game__placeTab-hint { font-size: 0.8rem; color: var(--muted); }
.game__panel h3 { margin: 1.1rem 0 0.5rem; font-size: 0.95rem; color: var(--muted); }
.game__chip--shape span { gap: 0.45rem; }
.game__hint { flex-basis: 100%; margin: 0.2rem 0 0; color: var(--muted); font-size: 0.85rem; line-height: 1.4; }
.game__line--keys { font-size: 0.82rem; color: var(--muted); }
.game__sub { margin: 0.3rem 0 0; color: var(--muted); font-size: 0.92rem; line-height: 1.45; }
.game__levels { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.game__levels li { padding: 0.65rem 0.8rem; border-radius: 0.8rem; background: var(--slot); border: 1px solid transparent; }
.game__levels li.st-near, .game__levels li.st-fog { opacity: 0.6; }
.game__level-title { display: block; font-weight: 700; font-size: 0.93rem; }
.game__level-state { display: block; font-size: 0.82rem; color: var(--muted); margin-top: 0.1rem; }

/* ---------- character ---------- */
.game__editor {
  position: absolute; right: 1rem; top: 50%; transform: translateY(-50%); width: min(24rem, calc(100vw - 2rem)); max-height: calc(100vh - 2rem); overflow: auto;
  background: var(--glass-strong); color: var(--text); border: 1px solid var(--edge); border-radius: 1.1rem; padding: 1.2rem 1.3rem;
  box-shadow: 0 18px 50px rgb(0 0 0 / 0.35); z-index: 21;
}
.game__editor h2 { margin: 0 0 0.3rem; font-size: 1.3rem; font-weight: 800; }
.game__field { display: grid; gap: 0.35rem; margin: 0.9rem 0 0.4rem; font-size: 0.9rem; color: var(--muted); }
.game__field input { background: rgb(255 255 255 / 0.08); color: var(--text); min-height: 2.75rem; border-radius: 0.7rem; border: 1px solid var(--edge); padding: 0 0.75rem; font: inherit; }
.game__option { border: 0; padding: 0; margin: 0.8rem 0 0; display: flex; flex-wrap: wrap; gap: 0.4rem; }
.game__option legend { font-size: 0.9rem; font-weight: 700; margin-bottom: 0.4rem; padding: 0; color: var(--muted); }
.game__chip, .game__color { position: relative; }
.game__chip input, .game__color input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.game__chip span { display: inline-flex; align-items: center; min-height: 2.75rem; padding: 0 0.9rem; border-radius: 0.8rem; border: 1px solid var(--edge); cursor: pointer; font-size: 0.9rem; font-weight: 600; background: rgb(255 255 255 / 0.06); color: var(--text); }
.game__chip input:checked + span { background: var(--accent); color: var(--accent-text); border-color: var(--accent); }
.game__color span { display: block; width: 2.75rem; height: 2.75rem; border-radius: 50%; border: 3px solid rgb(16 25 20); box-shadow: 0 0 0 1px var(--edge); cursor: pointer; }
.game__color input:checked + span { box-shadow: 0 0 0 3px var(--accent); }
.game__editor > .game__btn { margin-top: 1.1rem; }

/* ---------- notices and transitions ---------- */
/* going fast: thin lines streaming at the edges of the screen, the centre stays clear */
.game__speed {
  position: absolute; inset: -10%; pointer-events: none;
  background: repeating-conic-gradient(from 0deg, rgb(255 255 255 / 0) 0deg 2.2deg, rgb(255 255 255 / 0.55) 2.2deg 2.5deg, rgb(255 255 255 / 0) 2.5deg 5.3deg);
  -webkit-mask-image: radial-gradient(ellipse at center, transparent 46%, #000 78%); mask-image: radial-gradient(ellipse at center, transparent 46%, #000 78%);
  animation: game-speed 0.24s steps(4) infinite;
}
@keyframes game-speed { to { transform: rotate(5.3deg); } }
@media (prefers-reduced-motion: reduce) { .game__speed { display: none; } }
.game__notice {
  /* below the bar of buttons and the place tab, above the character: nothing covers it */
  position: absolute; left: 50%; top: max(8.5rem, 18vh); z-index: 12; transform: translateX(-50%); background: var(--glass-strong); color: var(--text);
  border: 1px solid var(--edge); padding: 0.65rem 1.1rem; border-radius: 0.9rem; font-size: 0.93rem; font-weight: 500;
  max-width: min(34rem, calc(100vw - 2rem)); text-align: center; pointer-events: none; box-shadow: 0 10px 30px rgb(0 0 0 / 0.25);
}
/* under the race clock, not on top of it */
.game__notice--low { top: 13.2rem; }
.game__whiteout { position: absolute; inset: 0; background: #fbfaf6; pointer-events: none; z-index: 16; }
.game__blackout { position: absolute; inset: 0; background: #0b0a09; pointer-events: none; z-index: 16; display: grid; place-items: center; padding: 1.5rem; }
.game__blackout p { margin: 0; color: #f1ead9; font-size: clamp(1.1rem, 2.4vw, 1.5rem); text-align: center; max-width: 28ch; }
.game__sleep { position: absolute; inset: 0; background: #0b0d12; pointer-events: none; transition: opacity 1.2s; z-index: 15; display: grid; place-items: center; color: #e9e4d8; font-size: 1.1rem; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }

/* ---------- loading ---------- */
.game__loading {
  position: absolute; inset: 0; z-index: 30; display: grid; place-content: center; justify-items: center; gap: 1rem;
  background: #101914; color: var(--text); font-size: 1.1rem; font-weight: 600;
}
.game__loading p { margin: 0; }
.game__loading .game__bar { display: block; width: 14rem; flex: none; }
.game__loading .game__bar span { background: var(--accent); }
.game__loading a { display: inline-flex; align-items: center; min-height: 2.75rem; color: var(--muted); font-size: 0.95rem; }

/* ---------- touch ---------- */
.game--touch { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; touch-action: none; }
.game--touch .game__overlay, .game--touch .game__map, .game--touch .game__panel, .game--touch .game__editor { touch-action: pan-y; overscroll-behavior: contain; }
.game--touch .game__rearrange { touch-action: none; }
.game--touch kbd { display: none; }
.game__stick {
  position: absolute; z-index: 5; left: calc(1.25rem + env(safe-area-inset-left)); bottom: calc(1.5rem + env(safe-area-inset-bottom));
  width: 8rem; height: 8rem; border-radius: 50%; display: grid; place-items: center; touch-action: none;
  background: rgb(12 19 15 / 0.38); border: 2px solid rgb(255 255 255 / 0.35);
}
.game__stick.is-running { border-color: var(--accent); }
.game__stick-knob { width: 3.4rem; height: 3.4rem; border-radius: 50%; background: rgb(255 255 255 / 0.72); box-shadow: 0 3px 10px rgb(0 0 0 / 0.35); pointer-events: none; }
.game__stick.is-running .game__stick-knob { background: var(--accent); }
.game__pads {
  position: absolute; z-index: 5; right: calc(1rem + env(safe-area-inset-right)); bottom: calc(1.25rem + env(safe-area-inset-bottom));
  display: grid; grid-template-columns: repeat(2, auto); gap: 0.6rem; justify-items: end; align-items: end;
}
.game__pad {
  width: 3.75rem; height: 3.75rem; padding: 0; border-radius: 50%; border: 2px solid rgb(255 255 255 / 0.35); touch-action: none;
  background: rgb(12 19 15 / 0.55); color: #fff; font: 700 0.82rem/1 var(--font-sans, system-ui, sans-serif); cursor: pointer;
}
.game__pad:active, .game__pad[aria-pressed="true"] { background: var(--accent); border-color: var(--accent); color: var(--accent-text); }
.game__pad--main { order: 4; width: 4.75rem; height: 4.75rem; font-size: 0.95rem; }
.game--touch .game__context {
  position: absolute; top: calc(.75rem + env(safe-area-inset-top)); left: calc(.9rem + env(safe-area-inset-left));
  display: flex; flex-direction: column; align-items: flex-start; gap: .55rem; pointer-events: none;
}
.game--touch .game__context button { pointer-events: auto; }
.game--touch .game__status { position: static; width: min(11.5rem, calc(100vw - 8.5rem)); }
.game--touch .game__energy { gap: .38rem; }
.game--touch .game__energy > span:first-child { width: 3.2rem; }

.game--touch .game__status .game__line { font-size: 0.85rem; }
.game--touch .game__tools { top: calc(0.75rem + env(safe-area-inset-top)); right: calc(0.75rem + env(safe-area-inset-right)); flex-wrap: nowrap; }
.game--touch .game__tool { padding: 0 1rem; white-space: nowrap; }
.game--touch .game__menu-box { width: min(17rem, calc(100vw - 1.5rem)); max-height: calc(100dvh - 5.5rem); overflow: auto; background: var(--glass-strong); }
.game--touch .game__minimap { top: calc(4.25rem + env(safe-area-inset-top)); right: calc(0.75rem + env(safe-area-inset-right)); bottom: auto; width: 88px; height: 88px; border-width: 2px; }
.game--touch .game__placeTab { position: static; max-width: calc(100vw - 8.5rem); }
.game--touch .game__hud--actions { bottom: calc(12rem + env(safe-area-inset-bottom)); width: max-content; max-width: calc(100vw - 1.5rem); }
.game--touch .game__hud--actions.game__hud--furnish { bottom: calc(1rem + env(safe-area-inset-bottom)); }
.game--touch .game__race { top: calc(11.5rem + env(safe-area-inset-top)); }
.game--touch .game__fish { top: auto; bottom: calc(12rem + env(safe-area-inset-bottom)); width: min(19rem, calc(100vw - 1.5rem)); min-width: 0; }
.game--touch .game__notice { top: calc(13.5rem + env(safe-area-inset-top)); width: max-content; }
.game--touch .game__panel { top: 0.75rem; bottom: 0.75rem; right: 0.75rem; width: min(26rem, calc(100vw - 1.5rem)); z-index: 21; }
.game--touch .game__overlay, .game--touch .game__map { padding: 0.75rem; }
.game--touch :is(.game__backpack, .game__build, .game__friends, .game__stations) { width: 100%; max-width: 46rem; max-height: calc(100dvh - 1.5rem); overflow: auto; background: var(--glass-strong); }
.game--touch .game__map-box { max-height: calc(100dvh - 1.5rem); }
.game--touch .game__map-box canvas { width: 100%; }
.game--touch .game__goto { white-space: nowrap; }
.game--touch .game__goto, .game--touch .game__goto select { width: 100%; max-width: none; }
.game--touch .game__editor { right: 0.75rem; width: calc(100vw - 1.5rem); max-width: 26rem; max-height: calc(100dvh - 1.5rem); }
.game--touch .game__plans-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.game--touch .game__plan-detail { flex-wrap: wrap; }
.game--touch .game__plan-detail .game__btn { width: 100%; justify-content: center; }
.game--touch .game__controls { grid-template-columns: 1fr; gap: 0.1rem; }
.game--touch .game__controls dd { margin-bottom: 0.6rem; }
.game--touch :is(.game__field input, .game__goto select) { font-size: 1rem; } /* under 16 px, the iPhone zooms the page in */
@media (orientation: landscape) and (max-height: 500px) {
  .game--touch .game__hud--actions, .game--touch .game__fish { bottom: calc(1rem + env(safe-area-inset-bottom)); max-width: calc(100vw - 23rem); }
  .game--touch .game__notice { top: 4.25rem; max-width: calc(100vw - 25rem); }
  .game--touch .game__race { top: 0.75rem; }
  .game--touch .game__fish { top: auto; } /* after the rule above: with both top and bottom the panel stretched over the whole screen */
  .game__stick { width: 7rem; height: 7rem; }
  .game__pad { width: 3.4rem; height: 3.4rem; }
  .game__pad--main { width: 4.2rem; height: 4.2rem; }
}
@media (max-width: 760px) {
  .game:not(.game--touch) .game__hud--actions { bottom: 14rem; max-width: calc(100vw - 2rem); }
}
@media (prefers-reduced-motion: reduce) {
  .game__bar span, .game__sleep, .game__canvas { transition: none; }
}

.game__quality { max-width: 9.5rem; padding-inline: 0.5rem 0.15rem; font: inherit; color: var(--accent); background: transparent; cursor: pointer; }
.game__quality option { color: #17241d; }
.game__world-ui, .game__context { display: contents; }
.game__status { max-width: 13.5rem; padding: 0.6rem 0.85rem; border-radius: 0.9rem; background: linear-gradient(115deg, rgb(9 22 17 / .87), rgb(12 24 20 / .68)); border: 1px solid var(--edge); }
.game__energy, .game__status .game__line { font-size: .81rem; }
.game__energy > span:first-child { width: 3.2rem; }
.game__energy .game__amount { font-size: .73rem; font-variant-numeric: tabular-nums; min-width: 1.5rem; text-align: right; }
.game__bar .game__health { background: #e5846a; }
.game__bar span.body { background: #98c490; }
.game__status .game__region { font-size: 1.05rem; }
.game__tool { font-size: .84rem; padding-inline: .75rem; border-radius: .7rem; }
.game__menu-box { max-height: calc(100dvh - 5rem); overflow: auto; }
.game__editor { padding: 1.45rem; border-color: rgb(249 210 139 / .27); background: linear-gradient(160deg, rgb(25 44 38 / .96), rgb(10 20 19 / .97)); }
.game__editor h2 { font: 550 1.8rem/1.1 'Source Serif 4 Variable', Georgia, serif; }
.game__kicker { color: var(--accent); font-size: .69rem; text-transform: uppercase; letter-spacing: .16em; margin: 0 0 .55rem; font-weight: 700; }
.game__start { display: flex; flex-wrap: wrap; gap: .55rem; margin-top: 1.1rem; }
.game__start button { flex-grow: 1; }
.game__compact-tools { display: none; }
.game--touch .game__compact-tools { display: contents; }
@media (max-width: 780px) {
  .game__compact-tools { display: contents; }
  .game__tools > .game__tool:not(.game__animals,[aria-controls="game-menu"]) { display: none; }
  .game__tools > .game__tool { padding-inline: .5rem; }
  .game__context .game__status { max-width: calc(100vw - 12rem); }
}
@media (max-width: 940px) { .game__tools kbd { display: none; } }
@media (max-width: 760px) and (min-height: 501px) {
  .game .game__editor { bottom: 0; top: auto; right: 0; transform: none; width: 100%; max-height: 63dvh; border-radius: 1.3rem 1.3rem 0 0; padding: 1rem; }
  .game__start { position: sticky; bottom: -1rem; padding: .8rem 0 1rem; background: #0e201c; }
}
@media (max-height: 500px) { .game .game__editor { width: min(50vw, 24rem); } }

.game__issue { display: grid; gap: .55rem; background: var(--slot); border-radius: .7rem; margin-block: .9rem; padding: 1rem; }
.game__letter, .game__guide { position: absolute; bottom: 1.2rem; left: 1rem; display: flex; align-items: center; gap: .85rem; max-width: min(23rem, 75vw); padding: .8rem 1rem; border-radius: .82rem; color: var(--text); background: var(--glass-strong); border: 1px solid #977749; box-shadow: 0 8px 26px #0f191944; text-align: left; cursor: pointer; font-size: .99rem; font-weight: 650; }
.game__letter:hover, .game__guide:hover { border-color: var(--accent); }
.game__letter small { display: block; font-size: .76rem; font-weight: 500; }
.game__letter svg, .game__letter small { color: var(--accent); }
.game__guide { font-size: .85rem; }
.game--touch :is(.game__letter,.game__guide) { position: static; max-width: calc(100vw - 8rem); padding: .5rem .7rem; font-size: .86rem; gap: .55rem; }
@media (max-height: 500px) {
  .game--touch :is(.game__letter,.game__guide) { position: absolute; top: 0; bottom: auto; left: calc(50vw - .9rem - env(safe-area-inset-left)); width: max-content; transform: translateX(-50%); max-width: 35vw; }
}
@media (max-height: 850px) { .game__editor .game__option { margin-top: .55rem; } .game__editor .game__field { margin-top: .55rem; } }

/* The whole floor stays interactive, including the front wall and door. */
/* Replace the status card while aiming. Keep the line of sight to the water clear. */
.game--skipping .game__status, .game--skipping .game__hud--actions { visibility: hidden; }
/* Keep the held button in place without redrawing the other actions
   on top of the player or the nearest contact. */
.game--skipping .game__skip-button { visibility:visible; }
.game--skipping .game__minimap { visibility:hidden; }
.game .game__notice.game__skip {
  display: grid; gap: .38rem; top: calc(.9rem + env(safe-area-inset-top));
  left: calc(1rem + env(safe-area-inset-left)); transform: none;
  width: min(19rem, 86vw); max-width: min(19rem, 86vw);
}
@media (max-width: 1050px) {
  .game--skipping .game__tools { visibility: hidden; }
}
@media (max-width: 660px) {
  .game .game__notice.game__skip { left: 50%; transform: translateX(-50%); }
}
.game--furnishing :is(.game__context,.game__minimap,.game__tools) { display:none; }
.game.game--furnishing .game__notice { top:calc(.75rem + env(safe-area-inset-top)); }
.game.game--furnishing .game__hud--actions.game__hud--furnish {
  width:max-content; max-width:calc(100vw - 1.5rem); bottom:calc(.75rem + env(safe-area-inset-bottom));
}
.game--furnishing .game__hud--furnish .game__btn { justify-content:center; padding-inline:.65rem; }
.game--furnishing .game__hud--furnish .game__line--keys { margin:.6rem 0 0; }
@media (min-aspect-ratio: 4/3) {
  .game.game--furnishing .game__hud--actions.game__hud--furnish, .game--furnishing .game__rearrange .game__window {
    position:absolute; left:auto; right:calc(.75rem + env(safe-area-inset-right)); top:50%; bottom:auto;
    width:min(24vw,13.4rem); transform:translateY(-50%); max-height:calc(100dvh - 1.5rem); overflow:auto;
  }
  .game--furnishing .game__rearrange .game__window { display:grid; gap:.65rem; text-align:center; }
  .game--furnishing .game__hud--furnish .game__btn { width:100%; padding-inline:.25rem; }
}
@media (max-height: 425px) {
  .game--furnishing .game__hud--furnish .game__line--keys { display:none; }
}
.release-list li{display:flex;gap:.8rem;margin:.5rem 0}.release-list time{color:#d7be92}.release-list a{text-decoration:underline}
.expedition{position:absolute;left:50%;transform:translateX(-50%);top:12%;display:flex;align-items:center;gap:12px;padding:5px 8px 5px 15px;border-radius:20px;background:#10221deb;color:#fff4da;max-width:90vw;pointer-events:auto;font-variant-numeric:tabular-nums}
</style>
