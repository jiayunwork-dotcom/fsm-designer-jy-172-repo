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
          <h1 class="text-xl font-bold text-gray-800">{{ stateMachine?.name || '分享设置' }}</h1>
          <p class="text-sm text-gray-500">管理协作者和权限</p>
        </div>
      </div>
      <div class="flex items-center gap-4">
        <button
          @click="router.push(`/designer/${smId}`)"
          class="px-4 py-2 border rounded-lg hover:bg-gray-50 transition"
        >
          返回编辑器
        </button>
      </div>
    </header>

    <main class="flex-1 p-6 overflow-auto">
      <div class="max-w-2xl mx-auto space-y-6">
        <div class="bg-white rounded-xl shadow-sm border p-6">
          <h2 class="text-lg font-semibold mb-4">添加协作者</h2>
          <div class="flex gap-3">
            <input
              v-model="newCollaboratorEmail"
              type="email"
              placeholder="输入协作者邮箱"
              class="flex-1 px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              @keyup.enter="handleAddCollaborator"
            />
            <select
              v-model="newCollaboratorPermission"
              class="px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="read">只读</option>
              <option value="write">可编辑</option>
            </select>
            <button
              @click="handleAddCollaborator"
              class="px-6 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition"
              :disabled="!canShare"
            >
              添加
            </button>
          </div>
        </div>

        <div class="bg-white rounded-xl shadow-sm border">
          <div class="p-4 border-b">
            <h2 class="text-lg font-semibold">协作者列表</h2>
          </div>
          
          <div v-if="loading" class="p-8 flex items-center justify-center">
            <div class="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
          </div>

          <div v-else class="divide-y">
            <div class="p-4 flex items-center justify-between bg-gray-50">
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 bg-blue-500 text-white rounded-full flex items-center justify-center font-bold">
                  {{ owner?.username?.charAt(0).toUpperCase() || 'O' }}
                </div>
                <div>
                  <div class="font-medium text-gray-800">{{ owner?.username || '所有者' }}</div>
                  <div class="text-sm text-gray-500">{{ owner?.email || '' }}</div>
                </div>
              </div>
              <span class="px-3 py-1 bg-blue-100 text-blue-600 text-sm rounded-full">
                所有者
              </span>
            </div>

            <div
              v-for="collab in collaborators"
              :key="collab.user_id"
              class="p-4 flex items-center justify-between hover:bg-gray-50 transition"
            >
              <div class="flex items-center gap-3">
                <div class="w-10 h-10 bg-gray-300 text-gray-700 rounded-full flex items-center justify-center font-bold">
                  {{ collab.username.charAt(0).toUpperCase() }}
                </div>
                <div>
                  <div class="font-medium text-gray-800">{{ collab.username }}</div>
                  <div class="text-sm text-gray-500">{{ collab.email }}</div>
                </div>
              </div>
              <div class="flex items-center gap-3">
                <select
                  v-model="collab.permission"
                  @change="handleUpdatePermission(collab)"
                  class="px-3 py-1 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  :disabled="!canShare"
                >
                  <option value="read">只读</option>
                  <option value="write">可编辑</option>
                </select>
                <button
                  @click="handleRemoveCollaborator(collab)"
                  class="p-2 text-red-500 hover:bg-red-50 rounded-lg transition"
                  :disabled="!canShare"
                  title="移除协作者"
                >
                  🗑️
                </button>
              </div>
            </div>

            <div v-if="collaborators.length === 0 && !loading" class="p-8 text-center text-gray-400">
              <div class="text-4xl mb-2">👥</div>
              <p>暂无协作者</p>
              <p class="text-sm">通过邮箱邀请他人协作</p>
            </div>
          </div>
        </div>
      </div>
    </main>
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
const collaborators = ref<any[]>([])
const loading = ref(false)
const newCollaboratorEmail = ref('')
const newCollaboratorPermission = ref('read')

const canShare = computed(() => {
  return stateMachine.value?.permission === 'owner'
})

const owner = computed(() => {
  if (stateMachine.value?.user_id === authStore.user?.id) {
    return authStore.user
  }
  return null
})

const fetchStateMachine = async () => {
  try {
    const { data } = await axios.get<StateMachine>(`/api/state-machines/${smId}`)
    stateMachine.value = data
  } catch (e) {
    console.error('Failed to fetch state machine:', e)
  }
}

const fetchCollaborators = async () => {
  loading.value = true
  try {
    const { data } = await axios.get(`/api/state-machines/${smId}/share`)
    collaborators.value = data
  } catch (e) {
    console.error('Failed to fetch collaborators:', e)
  } finally {
    loading.value = false
  }
}

const handleAddCollaborator = async () => {
  if (!newCollaboratorEmail.value.trim() || !canShare.value) return
  
  try {
    await axios.post(`/api/state-machines/${smId}/share`, {
      email: newCollaboratorEmail.value,
      permission: newCollaboratorPermission.value
    })
    newCollaboratorEmail.value = ''
    fetchCollaborators()
  } catch (e: any) {
    console.error('Failed to add collaborator:', e)
    alert(e.response?.data?.error || '添加协作者失败')
  }
}

const handleUpdatePermission = async (collab: any) => {
  if (!canShare.value) return
  
  try {
    await axios.put(`/api/state-machines/${smId}/share/${collab.user_id}`, {
      permission: collab.permission
    })
  } catch (e: any) {
    console.error('Failed to update permission:', e)
    alert(e.response?.data?.error || '更新权限失败')
    fetchCollaborators()
  }
}

const handleRemoveCollaborator = async (collab: any) => {
  if (!canShare.value) return
  if (!confirm(`确定要移除协作者 "${collab.username}" 吗？`)) return
  
  try {
    await axios.delete(`/api/state-machines/${smId}/share/${collab.user_id}`)
    fetchCollaborators()
  } catch (e: any) {
    console.error('Failed to remove collaborator:', e)
    alert(e.response?.data?.error || '移除协作者失败')
  }
}

onMounted(() => {
  fetchStateMachine()
  fetchCollaborators()
})
</script>
