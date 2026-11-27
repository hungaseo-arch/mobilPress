<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { Crosshair, Loader2, MapPin } from 'lucide-vue-next'
import BaseModal from '@/components/BaseModal.vue'
import ReportUploadField from '@/components/ReportUploadField.vue'
import { emptyInstallation } from '@/data/seed'
import { deleteReport } from '@/lib/drive-report'
import { isBranchScoped, maskSensitive, userBranch } from '@/lib/auth-state'
import { mapsUrl, workersFor } from '@/lib/format'
import { activeVehicles, findBranch, findVehicle, workBranches, workSites } from '@/lib/branches'
import { MASKED, maskedName, maskedValue } from '@/lib/mask'
import { lang, t } from '@/lib/i18n'
import { autoReceivedAmount, isValidDiscountRate } from '@/lib/api-helpers'
import { PAYMENT_STATUSES, type Installation, type InstallationForm, type PaymentStatus } from '@/lib/types'

const props = defineProps<{
  editing: Installation | null
  saving: boolean
  customerNames: string[]
  /** true 면 읽기 전용(조회) 모드 — 편집 권한 없는 사용자용 */
  readonly?: boolean
}>()

const emit = defineEmits<{
  close: []
  submit: [form: InstallationForm]
  preview: [fileId: string, fileName: string]
}>()

const form = reactive<InstallationForm>(
  props.editing
    ? {
        workDate: props.editing.workDate,
        branchCode: props.editing.branchCode ?? '',
        siteCode: props.editing.siteCode ?? '',
        vehicleCode: props.editing.vehicleCode ?? '',
        distributor: props.editing.distributor,
        customerName: props.editing.customerName,
        product: props.editing.product,
        rimSize: props.editing.rimSize,
        qty: props.editing.qty,
        serialNumbers: props.editing.serialNumbers,
        workTime: props.editing.workTime,
        odometer: props.editing.odometer,
        installArea: props.editing.installArea ?? '',
        locationUrl: props.editing.locationUrl ?? '',
        worker: props.editing.worker,
        enteredBy: props.editing.enteredBy,
        status: props.editing.status,
        note: props.editing.note,
        reportFileId: props.editing.reportFileId ?? '',
        reportFileName: props.editing.reportFileName ?? '',
        reportFileId2: props.editing.reportFileId2 ?? '',
        reportFileName2: props.editing.reportFileName2 ?? '',
        reportFileId3: props.editing.reportFileId3 ?? '',
        reportFileName3: props.editing.reportFileName3 ?? '',
        odometerFileId: props.editing.odometerFileId ?? '',
        odometerFileName: props.editing.odometerFileName ?? '',
        tirePrice: props.editing.tirePrice ?? 0,
        serviceFee: props.editing.serviceFee,
        mobilizationFee: props.editing.mobilizationFee,
        discountRate: props.editing.discountRate,
        receivedAmount: props.editing.receivedAmount,
        // 수금 열 도입 전 행(필드 없음)은 백필 SQL 과 같은 값 — 수금 완료, 수금액 = 수령액
        collectedAmount: props.editing.collectedAmount ?? props.editing.receivedAmount,
        collectedDate: props.editing.collectedDate ?? '',
        paymentStatus: props.editing.paymentStatus ?? 'paid',
        adjustReason: props.editing.adjustReason ?? '',
      }
    : {
        ...emptyInstallation,
        // 지점 계정: 지점은 자기 지점으로 고정, 요청고객은 기본값 없이 직접 입력(필수)
        ...(isBranchScoped.value ? { branchCode: userBranch.value, distributor: '' } : {}),
      },
)
// 지점이 비어 있던 기존 행(지점 구분 도입 전 실적)을 연 경우 — 저장하려면 지점을 채우도록 안내
const legacyUnassigned = Boolean(props.editing) && !props.editing!.branchCode
const branchError = ref(false)
watch(() => form.branchCode, (v) => { if (v) branchError.value = false })

// 저장 전에 취소하면, 이번 편집 세션 중 새로 업로드된(기존에 없던) 보고서는
// Drive에 고아 파일로 남지 않도록 함께 삭제합니다.
const initialFileIds = new Set(
  [
    props.editing?.reportFileId,
    props.editing?.reportFileId2,
    props.editing?.reportFileId3,
    props.editing?.odometerFileId,
  ].filter(Boolean),
)

function handleClose() {
  for (const fileId of [form.reportFileId, form.reportFileId2, form.reportFileId3, form.odometerFileId]) {
    if (fileId && !initialFileIds.has(fileId)) void deleteReport(fileId).catch(() => undefined)
  }
  emit('close')
}

// 금액 입력: 천단위 콤마 표시용 텍스트 모델 (저장은 숫자).
// 조회 전용 계정에는 가린 값을 보여줍니다 — 마스킹 대상은 항상 readonly(fieldset disabled)라
// set 이 호출될 일이 없지만, 만일을 대비해 쓰기도 막습니다.
function moneyModel(key: 'tirePrice' | 'serviceFee' | 'mobilizationFee' | 'receivedAmount' | 'collectedAmount') {
  return computed({
    get: () => (maskSensitive.value ? MASKED : form[key] ? Number(form[key]).toLocaleString('en-US') : ''),
    set: (value: string) => {
      if (maskSensitive.value) return
      form[key] = Number(value.replace(/[^\d]/g, '')) || 0
    },
  })
}

const tirePriceText = moneyModel('tirePrice')
const serviceFeeText = moneyModel('serviceFee')
const mobilizationFeeText = moneyModel('mobilizationFee')
const collectedAmountText = moneyModel('collectedAmount')

// 수령 예정액(청구액) 자동 계산: 서비스 비용 × (100 − 할인율)/100 + 출장비 (api-helpers 와 같은 식).
// 사용자가 직접 수정하면 자동 계산을 멈추고(수동 override), '자동 계산' 버튼으로 되돌립니다.
const autoReceived = computed(() => autoReceivedAmount(form))
// 신규 등록은 자동, 기존 값이 공식과 다르면(수동 조정분·옛 식으로 계산된 값) 수동 모드로 시작 — 저장된 수령액을 바꾸지 않습니다.
const receivedManual = ref(Boolean(props.editing) && props.editing!.receivedAmount !== autoReceived.value)

watch([() => form.serviceFee, () => form.discountRate, () => form.mobilizationFee], () => {
  if (!receivedManual.value) form.receivedAmount = autoReceived.value
})
if (!receivedManual.value) form.receivedAmount = autoReceived.value

const receivedAmountText = computed({
  get: () => (maskSensitive.value ? MASKED : form.receivedAmount ? Number(form.receivedAmount).toLocaleString('en-US') : ''),
  set: (value: string) => {
    if (maskSensitive.value) return
    form.receivedAmount = Number(value.replace(/[^\d]/g, '')) || 0
    receivedManual.value = true // 직접 입력 → 수동 모드
  },
})
function resetReceivedAuto() {
  receivedManual.value = false
  form.receivedAmount = autoReceived.value
}

// 수금 — 차이(수금액 − 청구액)는 자동 계산, 상태는 금액이 바뀔 때 자동으로 맞춥니다(면제는 사용자가 고른 그대로 유지).
const collectDiff = computed(() => (Number(form.collectedAmount) || 0) - (Number(form.receivedAmount) || 0))
const collectDiffText = computed(() => {
  if (maskSensitive.value) return MASKED
  const d = collectDiff.value
  return `${d > 0 ? '+' : d < 0 ? '−' : ''}Rp ${Math.abs(d).toLocaleString('en-US')}`
})
function autoPaymentStatus(): PaymentStatus {
  const collected = Number(form.collectedAmount) || 0
  if (collected <= 0) return 'unpaid'
  return collected < (Number(form.receivedAmount) || 0) ? 'partial' : 'paid'
}
watch([() => form.collectedAmount, () => form.receivedAmount], () => {
  if (form.paymentStatus !== 'waived') form.paymentStatus = autoPaymentStatus()
})
// 미수(아직 받지 않음)는 차이가 당연하므로 사유를 요구하지 않습니다. 그 밖에 차이가 있으면 사유 필수.
const reasonNeeded = computed(() => collectDiff.value !== 0 && form.paymentStatus !== 'unpaid')
const reasonError = ref(false)
watch([() => form.adjustReason, reasonNeeded], () => {
  if (!reasonNeeded.value || form.adjustReason.trim()) reasonError.value = false
})
const discountError = ref(false)
watch(() => form.discountRate, () => { discountError.value = false })

// 시리얼 번호: 수량(qty)과 동일한 개수의 개별 입력란으로 관리.
// 저장 시에는 기존과 같은 쉼표 연결 문자열로 합칩니다.
const serials = ref<string[]>(
  form.serialNumbers
    .split(',')
    .map((v) => v.trim())
    .filter((v) => v && v !== '-'),
)

function syncSerialCount(count: number) {
  const size = Math.max(0, Math.min(100, Number(count) || 0))
  while (serials.value.length < size) serials.value.push('')
  serials.value.length = size
}

syncSerialCount(form.qty)
watch(
  () => form.qty,
  (qty) => syncSerialCount(qty),
)

// 구글 위치: 현장에서 버튼 한 번으로 현재 좌표를 채웁니다(HTTPS 에서만 동작).
// 값은 'lat, lng' 문자열이며, 사용자가 지도 링크를 직접 붙여넣어도 그대로 저장합니다.
const locating = ref(false)
const locationError = ref('')
// 조회 전용 계정에는 지도 링크도 열어주지 않습니다(좌표가 URL 로 그대로 드러남).
const locationLink = computed(() => (maskSensitive.value ? '' : mapsUrl(form.locationUrl)))

// 고객명·요청고객·지역·위치 — 조회 전용 계정에는 가린 값을 보여줍니다.
// (maskedName/maskedValue 는 마스킹 대상이 아니면 원값을 그대로 돌려줍니다)
function nameModel(key: 'customerName' | 'distributor' | 'installArea') {
  return computed({
    get: () => maskedName(form[key]),
    set: (value: string) => {
      if (!maskSensitive.value) form[key] = value
    },
  })
}
const customerNameText = nameModel('customerName')
const distributorText = nameModel('distributor')
const installAreaText = nameModel('installArea')
const locationUrlText = computed({
  get: () => maskedValue(form.locationUrl),
  set: (value: string) => {
    if (!maskSensitive.value) form.locationUrl = value
  },
})
const adjustReasonText = computed({
  get: () => maskedValue(form.adjustReason),
  set: (value: string) => {
    if (!maskSensitive.value) form.adjustReason = value
  },
})
const discountRateText = computed({
  get: () => (maskSensitive.value ? MASKED : String(form.discountRate ?? 0)),
  set: (value: string) => {
    // 원값을 그대로 담고(0~100 정수 검사는 저장 시), 빈칸은 0
    if (!maskSensitive.value) form.discountRate = String(value).trim() === '' ? 0 : Number(value)
  },
})

function captureCurrentLocation() {
  locationError.value = ''
  if (!navigator.geolocation) {
    locationError.value = t('form.geoUnsupported')
    return
  }
  locating.value = true
  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords
      form.locationUrl = `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`
      locating.value = false
    },
    (error) => {
      locationError.value = error.message || t('form.geoFailed')
      locating.value = false
    },
    { enableHighAccuracy: true, timeout: 10000 },
  )
}

// 지점·거점·서비스 차량 — 차량을 고르면 그 차량의 지점·거점을 채우고,
// 지점을 다른 곳으로 바꾸면 그 지점 차량이 아닌 선택은 해제합니다.
// 지점 계정은 자기 지점 하나만(선택 불가) — KRG 같은 거점 코드 계정도 그 코드로 고정합니다.
const branchOptions = computed(() =>
  (isBranchScoped.value ? [findBranch(userBranch.value) ?? { code: userBranch.value, nameKo: userBranch.value, nameId: userBranch.value }] : workBranches).map(
    (b) => ({ value: b.code, label: `${b.code} · ${lang.value === 'ko' ? b.nameKo : b.nameId}` }),
  ),
)
const siteOptions = computed(() =>
  workSites.map((b) => ({ value: b.code, label: `${b.code} · ${lang.value === 'ko' ? b.nameKo : b.nameId}` })),
)
// 차량 라벨('1호차')은 한국어 데이터라 ID 화면에서는 코드와 소속 지점만 보여줍니다.
const vehicleOptions = computed(() =>
  activeVehicles.filter((v) => !isBranchScoped.value || v.branchCode === userBranch.value).map((v) => ({
    value: v.code,
    label: lang.value === 'ko' ? `${v.code} · ${v.label} (${v.branchCode})` : `${v.code} (${v.branchCode})`,
  })),
)
function onVehicleChange() {
  const v = findVehicle(form.vehicleCode)
  if (!v) return
  // 지점 계정은 지점을 바꾸지 않습니다(차량 목록도 자기 지점 차량만)
  if (!isBranchScoped.value) form.branchCode = v.branchCode
  form.siteCode = v.siteCode
}
function onBranchChange() {
  const v = findVehicle(form.vehicleCode)
  if (v && v.branchCode !== form.branchCode) form.vehicleCode = ''
}

// 작업자: 지점 운영팀(workersFor) 버튼으로 선택. 저장은 쉼표 연결 문자열.
// 명단에 없는 기존 값(수동 입력분·다른 지점 인원)은 그대로 보존합니다.
const operationTeam = computed(() => workersFor(form.branchCode))
const selectedWorkers = ref<string[]>(
  form.worker.split(',').map((v) => v.trim()).filter(Boolean),
)
const customWorkers = computed(() =>
  selectedWorkers.value.filter((w) => !operationTeam.value.includes(w)),
)
function toggleWorker(name: string) {
  const idx = selectedWorkers.value.indexOf(name)
  if (idx >= 0) selectedWorkers.value.splice(idx, 1)
  else selectedWorkers.value.push(name)
}

// form 의 개별 reportFileId/reportFileId2/reportFileId3 필드를 슬롯 배열로 변환/역변환합니다.
const reportFiles = computed<{ fileId: string; fileName: string }[]>(() =>
  [
    { fileId: form.reportFileId, fileName: form.reportFileName },
    { fileId: form.reportFileId2, fileName: form.reportFileName2 },
    { fileId: form.reportFileId3, fileName: form.reportFileName3 },
  ].filter((f) => f.fileId),
)

function onReportChange(files: { fileId: string; fileName: string }[]) {
  const slots = [...files, { fileId: '', fileName: '' }, { fileId: '', fileName: '' }, { fileId: '', fileName: '' }]
  form.reportFileId = slots[0].fileId
  form.reportFileName = slots[0].fileName
  form.reportFileId2 = slots[1].fileId
  form.reportFileName2 = slots[1].fileName
  form.reportFileId3 = slots[2].fileId
  form.reportFileName3 = slots[2].fileName
}

// 주행거리계 사진은 현장 상황(조도·통신 등)에 따라 촬영이 어려울 수 있어 선택 사항입니다(최대 1장).
const odometerFiles = computed<{ fileId: string; fileName: string }[]>(() =>
  form.odometerFileId ? [{ fileId: form.odometerFileId, fileName: form.odometerFileName }] : [],
)

function onOdometerChange(files: { fileId: string; fileName: string }[]) {
  form.odometerFileId = files[0]?.fileId ?? ''
  form.odometerFileName = files[0]?.fileName ?? ''
}

function onSubmit() {
  if (!form.customerName.trim()) return
  // 지점 필수 — 신규·수정 모두(기존 미배정 행도 수정 저장 시 지점을 채워야 함)
  if (!form.branchCode) {
    branchError.value = true
    return
  }
  if (!isValidDiscountRate(form.discountRate)) {
    discountError.value = true
    return
  }
  if (reasonNeeded.value && !form.adjustReason.trim()) {
    reasonError.value = true
    return
  }
  emit('submit', {
    ...form,
    worker: selectedWorkers.value.map((v) => v.trim()).filter(Boolean).join(', '),
    serialNumbers: serials.value.map((v) => v.trim()).filter(Boolean).join(', '),
    qty: Number(form.qty) || 0,
    tirePrice: Number(form.tirePrice) || 0,
    serviceFee: Number(form.serviceFee) || 0,
    mobilizationFee: Number(form.mobilizationFee) || 0,
    discountRate: Number(form.discountRate) || 0,
    receivedAmount: Number(form.receivedAmount) || 0,
    collectedAmount: Number(form.collectedAmount) || 0,
    collectedDate: form.collectedDate || '',
    paymentStatus: PAYMENT_STATUSES.includes(form.paymentStatus) ? form.paymentStatus : 'unpaid',
    adjustReason: form.adjustReason.trim(),
  })
}

const inputClass =
  'w-full rounded-md border border-border bg-secondary px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring'
const labelClass = 'mb-1.5 block text-xs font-medium text-muted-foreground'
</script>

<template>
  <BaseModal :title="readonly ? t('form.installation.view') : editing ? t('form.installation.edit') : t('form.installation.add')" @close="handleClose">
    <form class="space-y-4" @submit.prevent="onSubmit">
      <div class="grid gap-4 sm:grid-cols-2">
      <fieldset :disabled="readonly" class="contents">
        <div>
          <label :class="labelClass" for="workDate">{{ t('form.workDate') }}</label>
          <input id="workDate" v-model="form.workDate" type="date" :class="inputClass" required />
        </div>
        <div>
          <label :class="labelClass" for="branchCode">{{ t('unit.branch') }}</label>
          <select
            id="branchCode"
            v-model="form.branchCode"
            :class="[inputClass, 'disabled:cursor-not-allowed disabled:opacity-70']"
            :disabled="isBranchScoped"
            :aria-invalid="branchError"
            aria-describedby="branchCode-msg"
            @change="onBranchChange"
          >
            <option v-if="!isBranchScoped" value="">{{ t('unit.unassigned') }}</option>
            <option v-for="o in branchOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
          <div id="branchCode-msg">
            <p v-if="branchError" role="alert" class="mt-1 text-xs font-medium text-destructive">{{ t('form.branchRequired') }}</p>
            <p v-else-if="legacyUnassigned && !form.branchCode" data-hint="branch-fill" class="mt-1 text-xs text-muted-foreground">{{ t('form.branchFillHint') }}</p>
          </div>
        </div>
        <div>
          <label :class="labelClass" for="vehicleCode">{{ t('unit.vehicle') }}</label>
          <select id="vehicleCode" v-model="form.vehicleCode" :class="inputClass" @change="onVehicleChange">
            <option value="">{{ t('unit.none') }}</option>
            <option v-for="o in vehicleOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </div>
        <div>
          <label :class="labelClass" for="siteCode">{{ t('unit.site') }}</label>
          <select id="siteCode" v-model="form.siteCode" :class="inputClass">
            <option value="">{{ t('unit.none') }}</option>
            <option v-for="o in siteOptions" :key="o.value" :value="o.value">{{ o.label }}</option>
          </select>
        </div>
        <div>
          <label :class="labelClass" for="distributor">{{ t('form.distributor') }}</label>
          <input id="distributor" v-model="distributorText" :class="inputClass" :required="isBranchScoped" />
        </div>
        <div>
          <label :class="labelClass" for="customerName">{{ t('form.customerName') }}</label>
          <input
            id="customerName"
            v-model="customerNameText"
            :class="inputClass"
            :list="maskSensitive ? undefined : 'customer-names'"
            required
          />
          <!-- 고객 목록 자동완성은 조회 전용 계정에 노출하지 않습니다(마스킹 우회 경로) -->
          <datalist v-if="!maskSensitive" id="customer-names">
            <option v-for="name in customerNames" :key="name" :value="name" />
          </datalist>
        </div>
        <div>
          <label :class="labelClass" for="product">{{ t('form.product') }}</label>
          <input id="product" v-model="form.product" :class="inputClass" placeholder="ASC 6.00-9 S2000" />
        </div>
        <div>
          <label :class="labelClass" for="installArea">{{ t('form.installArea') }}</label>
          <input
            id="installArea"
            v-model="installAreaText"
            :class="inputClass"
            :placeholder="t('form.installAreaPlaceholder')"
          />
        </div>
        <div>
          <div class="flex items-center justify-between">
            <label :class="labelClass" for="locationUrl">{{ t('form.locationUrl') }}</label>
            <a
              v-if="locationLink"
              :href="locationLink"
              target="_blank"
              rel="noopener"
              class="mb-1.5 inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline"
            >
              <MapPin class="h-3.5 w-3.5" /> {{ t('form.openMap') }}
            </a>
          </div>
          <div class="flex gap-2">
            <input
              id="locationUrl"
              v-model="locationUrlText"
              :class="inputClass"
              :placeholder="t('form.locationPlaceholder')"
            />
            <button
              type="button"
              :disabled="locating"
              class="inline-flex h-[38px] shrink-0 items-center gap-1 rounded-md border border-border px-3 text-xs text-muted-foreground transition hover:border-primary hover:text-primary disabled:opacity-50"
              @click="captureCurrentLocation"
            >
              <Loader2 v-if="locating" class="h-3.5 w-3.5 animate-spin" />
              <Crosshair v-else class="h-3.5 w-3.5" />
              {{ locating ? t('form.locating') : t('form.useCurrentLocation') }}
            </button>
          </div>
          <p v-if="locationError" class="mt-1 text-xs text-destructive">{{ locationError }}</p>
        </div>
        <div>
          <label :class="labelClass" for="rimSize">{{ t('form.rimSize') }}</label>
          <input id="rimSize" v-model="form.rimSize" :class="inputClass" />
        </div>
        <div>
          <label :class="labelClass" for="qty">{{ t('form.qty') }}</label>
          <input id="qty" v-model.number="form.qty" type="number" min="0" :class="inputClass" />
        </div>
        <div class="sm:col-span-2">
          <span :class="labelClass">{{ t('form.serialNumbers') }}</span>
          <div v-if="serials.length" class="grid gap-2 sm:grid-cols-2">
            <div v-for="index in serials.length" :key="index" class="flex items-center gap-2">
              <span class="w-6 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{{ index }}.</span>
              <input
                v-model="serials[index - 1]"
                :aria-label="`${t('form.serialNumbers')} ${index}`"
                :class="inputClass"
                :placeholder="t('form.serialPlaceholder')"
              />
            </div>
          </div>
          <p v-else class="text-xs text-muted-foreground">-</p>
        </div>
        <div>
          <label :class="labelClass" for="workTime">{{ t('form.workTime') }}</label>
          <input id="workTime" v-model="form.workTime" :class="inputClass" placeholder="13.30–16.30" />
        </div>
        <div>
          <label :class="labelClass" for="odometer">{{ t('form.odometer') }}</label>
          <input
            id="odometer"
            v-model="form.odometer"
            type="text"
            inputmode="numeric"
            :class="inputClass"
            placeholder="1234"
          />
        </div>
        <div>
          <span :class="labelClass">{{ t('form.worker') }}</span>
          <div class="flex flex-wrap gap-2 pt-1">
            <button
              v-for="name in operationTeam"
              :key="name"
              :data-worker="name"
              type="button"
              class="inline-flex h-8 items-center rounded-md border px-3 text-sm transition-colors"
              :class="
                selectedWorkers.includes(name)
                  ? 'border-primary-40 bg-primary-soft font-bold text-primary'
                  : 'border-border bg-card font-medium text-muted-foreground hover:bg-secondary hover:text-foreground'
              "
              @click="toggleWorker(name)"
            >
              {{ name }}
            </button>
            <span v-for="name in customWorkers" :key="name" class="rounded-md border border-border px-3 py-1.5 text-sm text-muted-foreground">
              {{ name }}
            </span>
          </div>
        </div>
        <div v-if="editing && form.enteredBy">
          <span :class="labelClass">{{ t('form.enteredBy') }}</span>
          <p class="px-1 py-2 text-sm text-muted-foreground">{{ form.enteredBy }}</p>
        </div>
        <div>
          <label :class="labelClass" for="instStatus">{{ t('form.status') }}</label>
          <select id="instStatus" v-model="form.status" :class="inputClass">
            <option value="completed">{{ t('status.completed') }}</option>
            <option value="pending">{{ t('status.pending') }}</option>
            <option value="cancelled">{{ t('status.cancelled') }}</option>
          </select>
        </div>
        <div>
          <label :class="labelClass" for="tirePrice">{{ t('form.tirePrice') }}</label>
          <input id="tirePrice" v-model="tirePriceText" type="text" inputmode="numeric" :class="inputClass" />
          <p class="mt-1 text-xs text-muted-foreground">{{ t('form.tirePriceHint') }}</p>
        </div>
        <div>
          <label :class="labelClass" for="serviceFee">{{ t('form.serviceFee') }}</label>
          <input id="serviceFee" v-model="serviceFeeText" type="text" inputmode="numeric" :class="inputClass" />
        </div>
        <div>
          <label :class="labelClass" for="mobilizationFee">{{ t('form.mobilizationFee') }}</label>
          <input id="mobilizationFee" v-model="mobilizationFeeText" type="text" inputmode="numeric" :class="inputClass" />
        </div>
        <div>
          <label :class="labelClass" for="discountRate">{{ t('form.discountRate') }}</label>
          <input
            id="discountRate"
            v-model="discountRateText"
            :type="maskSensitive ? 'text' : 'number'"
            inputmode="numeric"
            step="any"
            :class="inputClass"
            :aria-invalid="discountError"
            aria-describedby="discountRate-msg"
          />
          <div id="discountRate-msg">
            <p v-if="discountError" role="alert" class="mt-1 text-xs font-medium text-destructive">{{ t('form.discountRange') }}</p>
            <p v-else class="mt-1 text-xs text-muted-foreground">{{ t('form.discountHint') }}</p>
          </div>
        </div>
        <div>
          <div class="flex items-center justify-between">
            <label :class="labelClass" for="receivedAmount">{{ t('form.receivedAmount') }}</label>
            <button
              v-if="receivedManual"
              type="button"
              class="text-xs text-primary underline-offset-2 hover:underline"
              @click="resetReceivedAuto"
            >
              {{ t('form.autoCalc') }}
            </button>
            <span v-else class="text-xs text-muted-foreground">{{ t('form.autoCalcOn') }}</span>
          </div>
          <input id="receivedAmount" v-model="receivedAmountText" type="text" inputmode="numeric" :class="inputClass" />
        </div>
        <!-- 수금 (카드 mp-smg-04) — 청구·수령 예정액(위) 대비 실제 수금액, 차이는 자동 -->
        <div>
          <label :class="labelClass" for="collectedAmount">{{ t('form.collectedAmount') }}</label>
          <input id="collectedAmount" v-model="collectedAmountText" type="text" inputmode="numeric" :class="inputClass" />
        </div>
        <div>
          <label :class="labelClass" for="collectedDate">{{ t('form.collectedDate') }}</label>
          <input id="collectedDate" v-model="form.collectedDate" type="date" :class="inputClass" />
        </div>
        <div>
          <span :class="labelClass">{{ t('form.collectDiff') }}</span>
          <p
            data-field="collect-diff"
            :data-diff="maskSensitive ? undefined : collectDiff"
            aria-live="polite"
            class="rounded-md border border-dashed border-border px-3 py-2 text-sm font-bold tabular-nums"
            :class="collectDiff === 0 || maskSensitive ? 'text-foreground' : 'text-destructive'"
          >
            {{ collectDiffText }}
          </p>
        </div>
        <div>
          <label :class="labelClass" for="paymentStatus">{{ t('form.paymentStatus') }}</label>
          <select id="paymentStatus" v-model="form.paymentStatus" :class="inputClass">
            <option v-for="s in PAYMENT_STATUSES" :key="s" :value="s">{{ maskSensitive ? MASKED : t(`pay.${s}`) }}</option>
          </select>
        </div>
        <div class="sm:col-span-2">
          <label :class="labelClass" for="adjustReason">{{ t('form.adjustReason') }}</label>
          <input
            id="adjustReason"
            v-model="adjustReasonText"
            type="text"
            :class="inputClass"
            :aria-invalid="reasonError"
            :aria-required="reasonNeeded"
            aria-describedby="adjustReason-msg"
          />
          <div id="adjustReason-msg">
            <p v-if="reasonError" role="alert" class="mt-1 text-xs font-medium text-destructive">{{ t('form.adjustReasonRequired') }}</p>
            <p v-else class="mt-1 text-xs text-muted-foreground">{{ t('form.adjustReasonHint') }}</p>
          </div>
        </div>
        <div class="sm:col-span-2">
          <label :class="labelClass" for="note">{{ t('form.note') }}</label>
          <textarea id="note" v-model="form.note" rows="3" :class="inputClass" />
        </div>
      </fieldset>
      </div>

      <ReportUploadField
        :files="odometerFiles"
        :work-date="form.workDate"
        :customer-name="form.customerName"
        :qty="form.qty"
        kind="odometer"
        :max-files="1"
        @change="onOdometerChange"
        @preview="(fileId, fileName) => emit('preview', fileId, fileName)"
      />

      <ReportUploadField
        :files="reportFiles"
        :work-date="form.workDate"
        :customer-name="form.customerName"
        :qty="form.qty"
        @change="onReportChange"
        @preview="(fileId, fileName) => emit('preview', fileId, fileName)"
      />

      <div class="flex justify-end gap-2 border-t border-border pt-4">
        <button
          type="button"
          class="inline-flex h-10 items-center justify-center rounded-md border border-border bg-card px-6 text-sm font-medium text-foreground transition-colors hover:bg-secondary"
          @click="handleClose"
        >
          {{ readonly ? t('aria.close') : t('btn.cancel') }}
        </button>
        <button
          v-if="!readonly"
          type="submit"
          :disabled="saving"
          class="inline-flex h-10 items-center justify-center rounded-md bg-primary px-6 text-sm font-bold text-primary-foreground transition-colors hover:bg-primary-hover active:bg-primary-active disabled:opacity-50"
        >
          {{ saving ? t('btn.saving') : editing ? t('btn.update') : t('btn.save') }}
        </button>
      </div>
    </form>
  </BaseModal>
</template>
