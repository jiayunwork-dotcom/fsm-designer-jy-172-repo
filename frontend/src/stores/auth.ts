import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import axios from '@/utils/axios'
import type { UserInfo, AuthResponse } from '@/types/fsm'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string | null>(null)
  const user = ref<UserInfo | null>(null)
  const isAuthenticated = computed(() => !!token.value && !!user.value)

  const setAuth = (data: AuthResponse) => {
    token.value = data.token
    user.value = data.user
    localStorage.setItem('fsm_token', data.token)
  }

  const logout = () => {
    token.value = null
    user.value = null
    localStorage.removeItem('fsm_token')
  }

  const login = async (username: string, password: string) => {
    const { data } = await axios.post<AuthResponse>('/api/auth/login', { username, password })
    setAuth(data)
    return data
  }

  const register = async (username: string, email: string, password: string) => {
    const { data } = await axios.post<AuthResponse>('/api/auth/register', { username, email, password })
    setAuth(data)
    return data
  }

  const me = async () => {
    const { data } = await axios.get<UserInfo>('/api/auth/me')
    user.value = data
    return data
  }

  const initFromStorage = () => {
    const savedToken = localStorage.getItem('fsm_token')
    if (savedToken) {
      token.value = savedToken
      me().catch(() => {
        logout()
      })
    }
  }

  return {
    token,
    user,
    isAuthenticated,
    login,
    register,
    me,
    logout,
    initFromStorage,
    setAuth
  }
}, {
  persist: {
    key: 'fsm_auth',
    paths: ['token', 'user']
  }
})
