import { API_BASE_URL } from "@/lib/config"

export interface ApiError {
  message: string
  status?: number
  details?: any
}

class ApiClient {
  private baseUrl: string

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl
  }

  private async request<T>(
    path: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${path}`
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      ...options.headers,
    }

    const res = await fetch(url, { ...options, headers })

    if (!res.ok) {
      let detail: any = undefined
      try {
        const body = await res.json()
        detail = body.detail || body.message || body
      } catch {
        detail = res.statusText
      }
      throw {
        message: `API error: ${res.status}`,
        status: res.status,
        details: detail,
      } as ApiError
    }

    if (res.status === 204) {
      return undefined as T
    }

    return res.json()
  }

  get<T>(path: string, params?: Record<string, string | number | boolean>): Promise<T> {
    let url = path
    if (params) {
      const search = new URLSearchParams()
      for (const [key, value] of Object.entries(params)) {
        search.set(key, String(value))
      }
      const qs = search.toString()
      if (qs) url += `?${qs}`
    }
    return this.request<T>(url, { method: "GET" })
  }

  post<T>(path: string, body?: any, headers?: HeadersInit): Promise<T> {
    return this.request<T>(path, {
      method: "POST",
      body: body ? JSON.stringify(body) : undefined,
      headers,
    })
  }

  put<T>(path: string, body: unknown, headers?: HeadersInit): Promise<T> {
    return this.request<T>(path, {
      method: "PUT",
      body: JSON.stringify(body),
      headers,
    })
  }

  patch<T>(path: string, body?: any): Promise<T> {
    return this.request<T>(path, {
      method: "PATCH",
      body: body ? JSON.stringify(body) : undefined,
    })
  }

  delete<T>(path: string, headers?: HeadersInit): Promise<T> {
    return this.request<T>(path, { method: "DELETE", headers })
  }

  // Multipart file upload
  async uploadFile<T>(path: string, file: File, headers?: HeadersInit): Promise<T> {
    const formData = new FormData()
    formData.append("file", file)
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      body: formData,
      headers,
    })
    if (!res.ok) {
      let detail: any = undefined
      try {
        const body = await res.json()
        detail = body.detail || body.message || body
      } catch {
        detail = res.statusText
      }
      throw {
        message: `Upload error: ${res.status}`,
        status: res.status,
        details: detail,
      } as ApiError
    }
    return res.json()
  }
}

export const api = new ApiClient(process.env.NEXT_PUBLIC_API_BASE_URL?.trim() ? "" : API_BASE_URL)
