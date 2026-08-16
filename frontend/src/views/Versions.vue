<template>
  <div class="h-screen flex flex-col bg-gray-50">
    <header class="bg-white border-b px-6 py-4 flex items-center justify-between shadow-sm">
      <div class="flex items-center gap-4">
        <button
          @click="router.back()"
          class="p-2 hover:bg-gray-100 rounded-lg transition"
        >
          ←
        </button>
        <div>
          <h1 class="text-xl font-bold text-gray-800">{{ stateMachine?.name || '版本历史' }}</h1>
          <p class="text-sm text-gray-500">版本历史记录</p>
        </div>
      </div>
      <div class="flex items-center gap-4">
        <button
          @click="handleCreateTag"
          class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition flex items-center gap-2"
          :disabled="!canEdit"
        >
          <span>+</span>
          创建版本标签
        </button>
        <button
          @click="router.push(`/designer/${smId}`)"
          class="px-4 py-2 border rounded-lg hover:bg-gray-50 transition"
        >
          返回编辑器
        </button>
      </div>
    </header>

    <main class="flex-1 p-6 overflow-auto">
      <div class="max-w-4xl mx-auto">
        <div v-if="loading" class="flex items-center justify-center py-20">
          <div class="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
        </div>

        <div v-else-if="versions.length === 0" class="flex flex-col items-center justify-center py-20 text-gray-400">
          <div class="text-6xl mb-4">📜</div>
          <p class="text-lg">暂无版本历史</p>
          <p class="text-sm mt-2">创建第一个版本标签来记录重要的里程碑</p>
          <button
            @click="handleCreateTag"
            class="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
            :disabled="!canEdit"
          >
            创建版本标签
          </button>
        </div>

        <div v-else class="space-y-4">
          <div
            v-for="(version, index) in versions"
            :key="version.id"
            class="bg-white rounded-xl shadow-sm border hover:shadow-md transition"
          >
            <div class="p-4 flex items-start justify-between">
              <div class="flex items-start gap-4">
                <div class="flex flex-col items-center">
                  <div
                    class="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold"
                    :class="index === 0 ? 'bg-green-500' : 'bg-blue-500'"
                  >
                    {{ index === 0 ? '✓' : '📌' }}
                  </div>
                  <div v-if="index < versions.length - 1" class="w-0.5 h-full bg-gray-200 mt-2"></div>
                </div>
                <div>
                  <div class="flex items-center gap-2">
                    <h3 class="font-semibold text-gray-800">{{ version.version_tag || '未命名版本' }}</h3>
                    <span v-if="index === 0" class="px-2 py-0.5 bg-green-100 text-green-600 text-xs rounded-full">
                      当前
                    </span>
                  </div>
                  <p class="text-sm text-gray-500 mt-1">{{ version.description || '暂无描述' }}</p>
                  <div class="flex items-center gap-4 mt-2 text-xs text-gray-400">
                    <span>👤 {{ version.created_by }}</span>
                    <span>🕐 {{ formatDate(version.created_at) }}</span>
                  </div>
                </div>
              </div>
              <div class="flex items-center gap-2">
                <button
                  @click="handleViewVersion(version)"
                  class="px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition"
                >
                  查看
                </button>
                <button
                  v-if="canEdit && index !== 0"
                  @click="handleRestoreVersion(version)"
                  class="px-3 py-1.5 text-sm text-blue-600 hover:bg-blue-50 rounded-lg transition"
                >
                  恢复
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>

    <div v-if="showCreateTag" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl p-6 w-96">
        <h3 class="text-lg font-semibold mb-4">创建版本标签</h3>
        <input
          v-model="newTag"
          type="text"
          class="w-full px-4 py-2 border rounded-lg mb-3"
          placeholder="版本标签 (如: v1.0.0)"
          @keyup.enter="handleConfirmCreateTag"
        />
        <textarea
          v-model="newDescription"
          class="w-full px-4 py-2 border rounded-lg mb-4 resize-none"
          placeholder="版本描述"
          rows="3"
        ></textarea>
        <div class="flex justify-end gap-2">
          <button
            @click="showCreateTag = false"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
          >
            取消
          </button>
          <button
            @click="handleConfirmCreateTag"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            创建
          </button>
        </div>
      </div>
    </div>

    <div v-if="viewingVersion" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl w-4/5 h-4/5 flex flex-col">
        <div class="flex items-center justify-between p-4 border-b">
          <h3 class="text-lg font-semibold">
            查看版本: {{ viewingVersion.version_tag || '未命名版本' }}
          </h3>
          <button @click="viewingVersion = null" class="text-gray-500 hover:text-gray-700">✕</button>
        </div>
        <div class="flex-1 overflow-auto p-4">
          <pre class="text-sm bg-gray-50 p-4 rounded-lg overflow-auto">{{ JSON.stringify(viewingVersion.content, null, 2) }}</pre>
        </div>
        <div class="p-4 border-t flex justify-end gap-2">
          <button
            @click="viewingVersion = null"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
          >
            关闭
          </button>
          <button
            v-if="canEdit"
            @click="handleRestoreVersion(viewingVersion); viewingVersion = null"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            恢复此版本
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import axios from '@/utils/axios'
import type { StateMachine } from '@/types/fsm'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const smId = route.params.id as string
const stateMachine = ref<StateMachine | null>(null)
const versions = ref<any[]>([])
const loading = ref(false)
const showCreateTag = ref(false)
const newTag = ref('')
const newDescription = ref('')
const viewingVersion = ref<any>(null)

const canEdit = computed(() => {
  const perm = stateMachine.value?.permission
  return perm === 'owner' || perm === 'write'
})

const fetchStateMachine = async () => {
  try {
    const { data } = await axios.get<StateMachine>(`/api/state-machines/${smId}`)
    stateMachine.value = data
  } catch (e) {
    console.error('Failed to fetch state machine:', e)
  }
}

const fetchVersions = async () => {
  loading.value = true
  try {
    const { data } = await axios.get(`/api/state-machines/${smId}/versions`)
    versions.value = data
  } catch (e) {
    console.error('Failed to fetch versions:', e)
  } finally {
    loading.value = false
  }
}

const handleCreateTag = () => {
  newTag.value = ''
  newDescription.value = ''
  showCreateTag.value = true
}

const handleConfirmCreateTag = async () => {
  if (!newTag.value.trim()) return
  
  try {
    await axios.post(`/api/state-machines/${smId}/versions`, {
      version_tag: newTag.value,
      description: newDescription.value
    })
    showCreateTag.value = false
    fetchVersions()
  } catch (e) {
    console.error('Failed to create version:', e)
    alert('创建版本失败')
  }
}

const handleViewVersion = async (version: any) => {
  try {
    const { data } = await axios.get(`/api/state-machines/${smId}/versions/${version.id}`)
    viewingVersion.value = { ...version, content: data.content }
  } catch (e) {
    console.error('Failed to fetch version content:', e)
  }
}

const handleRestoreVersion = async (version: any) => {
  if (!confirm(`确定要恢复到版本 "${version.version_tag || '未命名版本'}" 吗？当前内容将被覆盖。`)) {
    return
  }
  
  try {
    const { data } = await axios.get(`/api/state-machines/${smId}/versions/${version.id}`)
    await axios.put(`/api/state-machines/${smId}`, {
      content: data.content
    })
    alert('恢复成功')
    router.push(`/designer/${smId}`)
  } catch (e) {
    console.error('Failed to restore version:', e)
    alert('恢复失败')
  }
}

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr)
  return date.toLocaleDateString('zh-CN', { 
    year: 'numeric',
    month: 'short', 
    day: 'numeric', 
    hour: '2-digit', 
    minute: '2-digit' 
  })
}

onMounted(() => {
  fetchStateMachine()
  fetchVersions()
})
</script>
