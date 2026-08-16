import axios from 'axios'

const instance = axios.create({
  timeout: 30000
})

instance.interceptors.request.use((config) => {
  const token = localStorage.getItem('fsm_token')
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

instance.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('fsm_token')
      window.location.href = '/login'
    }
    return Promise.reject(error)
  }
)

export default instance
