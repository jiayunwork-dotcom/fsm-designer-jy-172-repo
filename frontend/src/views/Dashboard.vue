<template>
  <div class="h-screen flex flex-col bg-gray-50">
    <header class="bg-white border-b px-6 py-4 flex items-center justify-between shadow-sm">
      <div class="flex items-center gap-4">
        <h1 class="text-xl font-bold text-gray-800">FSM Designer</h1>
        <span class="text-gray-400">|</span>
        <span class="text-gray-600">我的状态机</span>
      </div>
      <div class="flex items-center gap-4">
        <button
          @click="handleCreate"
          class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition flex items-center gap-2"
        >
          <span>+</span>
          新建状态机
        </button>
        <div class="flex items-center gap-2">
          <span class="text-gray-600">{{ authStore.user?.username }}</span>
          <button
            @click="handleLogout"
            class="px-3 py-1 text-gray-600 hover:text-gray-800 border rounded hover:bg-gray-50 transition"
          >
            退出
          </button>
        </div>
      </div>
    </header>

    <div class="flex-1 flex overflow-hidden">
      <aside class="w-64 bg-white border-r p-4 flex flex-col gap-4">
        <div class="flex items-center gap-2">
          <input
            v-model="searchQuery"
            type="text"
            placeholder="搜索状态机..."
            class="flex-1 px-3 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        
        <div class="space-y-1">
          <div
            class="px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-100 transition flex items-center gap-2"
            :class="{ 'bg-blue-50 text-blue-600': !selectedFolder }"
            @click="selectedFolder = null; fetchStateMachines()"
          >
            <span>📁</span>
            <span>全部</span>
          </div>
          <div
            v-for="folder in folders"
            :key="folder.id"
            class="px-3 py-2 rounded-lg cursor-pointer hover:bg-gray-100 transition flex items-center gap-2 justify-between group"
            :class="{ 'bg-blue-50 text-blue-600': selectedFolder === folder.id }"
            @click="selectedFolder = folder.id; fetchStateMachines()"
          >
            <div class="flex items-center gap-2">
              <span>📂</span>
              <span class="truncate">{{ folder.name }}</span>
            </div>
          </div>
        </div>
        
        <button
          @click="showCreateFolder = true"
          class="mt-auto px-3 py-2 border border-dashed rounded-lg text-gray-500 hover:border-blue-500 hover:text-blue-500 transition text-sm"
        >
          + 新建文件夹
        </button>
      </aside>

      <main class="flex-1 p-6 overflow-auto">
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <div
            v-for="sm in stateMachines"
            :key="sm.id"
            class="bg-white rounded-xl shadow-sm border hover:shadow-md transition cursor-pointer group"
            @click="router.push(`/designer/${sm.id}`)"
          >
            <div class="h-40 bg-gradient-to-br from-gray-100 to-gray-200 rounded-t-xl flex items-center justify-center">
              <div v-if="sm.thumbnail" class="w-full h-full rounded-t-xl bg-cover bg-center" :style="{ backgroundImage: `url(${sm.thumbnail})` }"></div>
              <div v-else class="text-gray-400 text-4xl">⚙️</div>
            </div>
            <div class="p-4">
              <h3 class="font-semibold text-gray-800 truncate">{{ sm.name }}</h3>
              <p class="text-sm text-gray-500 mt-1 truncate">{{ sm.description || '暂无描述' }}</p>
              <div class="flex items-center justify-between mt-3">
                <span class="text-xs text-gray-400">{{ formatDate(sm.updated_at) }}</span>
                <div class="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition">
                  <button
                    @click.stop="router.push(`/versions/${sm.id}`)"
                    class="p-1 hover:bg-gray-100 rounded text-gray-500"
                    title="版本历史"
                  >
                    📜
                  </button>
                  <button
                    @click.stop="router.push(`/share/${sm.id}`)"
                    class="p-1 hover:bg-gray-100 rounded text-gray-500"
                    title="分享"
                  >
                    🔗
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div
            v-if="stateMachines.length === 0 && !loading"
            class="col-span-full flex flex-col items-center justify-center py-20 text-gray-400"
          >
            <div class="text-6xl mb-4">📭</div>
            <p class="text-lg">暂无状态机</p>
            <button
              @click="handleCreate"
              class="mt-4 px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
            >
              创建第一个状态机
            </button>
          </div>
        </div>
      </main>
    </div>

    <div v-if="showCreateFolder" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl p-6 w-96">
        <h3 class="text-lg font-semibold mb-4">新建文件夹</h3>
        <input
          v-model="newFolderName"
          type="text"
          class="w-full px-4 py-2 border rounded-lg mb-4"
          placeholder="文件夹名称"
          @keyup.enter="handleCreateFolder"
        />
        <div class="flex justify-end gap-2">
          <button
            @click="showCreateFolder = false"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
          >
            取消
          </button>
          <button
            @click="handleCreateFolder"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
          >
            创建
          </button>
        </div>
      </div>
    </div>

    <div v-if="showCreateSM" class="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div class="bg-white rounded-xl p-6 w-[700px] max-h-[90vh] overflow-y-auto">
        <h3 class="text-lg font-semibold mb-4">新建状态机</h3>
        <input
          v-model="newSMName"
          type="text"
          class="w-full px-4 py-2 border rounded-lg mb-6"
          placeholder="状态机名称"
          @keyup.enter="handleConfirmCreate"
        />
        
        <h4 class="text-sm font-medium text-gray-700 mb-3">选择模板</h4>
        <div class="grid grid-cols-2 gap-3 mb-6">
          <div
            v-for="template in allTemplates"
            :key="template.id"
            class="p-4 border-2 rounded-xl cursor-pointer transition hover:border-blue-400 hover:bg-blue-50"
            :class="{
              'border-blue-500 bg-blue-50': selectedTemplateId === template.id,
              'border-gray-200': selectedTemplateId !== template.id
            }"
            @click="selectedTemplateId = template.id"
          >
            <div class="flex items-start gap-3">
              <span class="text-3xl">{{ template.icon }}</span>
              <div class="flex-1 min-w-0">
                <h5 class="font-medium text-gray-800">{{ template.name }}</h5>
                <p class="text-xs text-gray-500 mt-1 line-clamp-2">{{ template.description }}</p>
              </div>
            </div>
          </div>
        </div>
        
        <div class="flex justify-end gap-2">
          <button
            @click="showCreateSM = false"
            class="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-lg transition"
          >
            取消
          </button>
          <button
            @click="handleConfirmCreate"
            :disabled="!newSMName.trim()"
            class="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition disabled:opacity-50 disabled:cursor-not-allowed"
          >
            创建
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import axios from '@/utils/axios'
import type { StateMachine } from '@/types/fsm'
import { fsmTemplates, blankTemplate } from '@/templates/fsmTemplates'

const router = useRouter()
const authStore = useAuthStore()

const stateMachines = ref<StateMachine[]>([])
const folders = ref<any[]>([])
const selectedFolder = ref<string | null>(null)
const searchQuery = ref('')
const loading = ref(false)

const showCreateFolder = ref(false)
const newFolderName = ref('')

const showCreateSM = ref(false)
const newSMName = ref('')
const selectedTemplateId = ref('blank')

const allTemplates = computed(() => [blankTemplate, ...fsmTemplates])

const fetchStateMachines = async () => {
  loading.value = true
  try {
    const params: Record<string, string> = {}
    if (selectedFolder.value) params.folder_id = selectedFolder.value
    if (searchQuery.value) params.search = searchQuery.value
    
    const { data } = await axios.get<StateMachine[]>('/api/state-machines', { params })
    stateMachines.value = data
  } catch (e) {
    console.error('Failed to fetch state machines:', e)
  } finally {
    loading.value = false
  }
}

const fetchFolders = async () => {
  try {
    const { data } = await axios.get('/api/folders')
    folders.value = data
  } catch (e) {
    console.error('Failed to fetch folders:', e)
  }
}

const handleCreate = () => {
  newSMName.value = ''
  selectedTemplateId.value = 'blank'
  showCreateSM.value = true
}

const handleConfirmCreate = async () => {
  if (!newSMName.value.trim()) return
  
  const template = allTemplates.value.find(t => t.id === selectedTemplateId.value) || blankTemplate
  
  try {
    const { data } = await axios.post<StateMachine>('/api/state-machines', {
      name: newSMName.value,
      folder_id: selectedFolder.value,
      content: JSON.parse(JSON.stringify(template.content))
    })
    showCreateSM.value = false
    router.push(`/designer/${data.id}`)
  } catch (e) {
    console.error('Failed to create state machine:', e)
  }
}

const handleCreateFolder = async () => {
  if (!newFolderName.value.trim()) return
  
  try {
    await axios.post('/api/folders', {
      name: newFolderName.value,
      parent_id: selectedFolder.value
    })
    showCreateFolder.value = false
    newFolderName.value = ''
    fetchFolders()
  } catch (e) {
    console.error('Failed to create folder:', e)
  }
}

const handleLogout = () => {
  authStore.logout()
  router.push('/login')
}

const formatDate = (dateStr: string) => {
  const date = new Date(dateStr)
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
}

onMounted(() => {
  fetchStateMachines()
  fetchFolders()
})
</script>
