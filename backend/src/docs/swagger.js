const envelope = (schema) => ({
  type: 'object',
  properties: {
    success: { type: 'boolean', example: true },
    message: { type: 'string' },
    data: schema
  }
});

const bearer = [{ bearerAuth: [] }];

const spec = {
  openapi: '3.0.3',
  info: {
    title: 'Sữa Chi Mai API',
    version: '1.0.0',
    description: 'REST API cửa hàng sữa. Authorize bằng JWT từ `POST /api/auth/login`.'
  },
  servers: [{ url: '/', description: 'Current host' }],
  tags: [
    { name: 'Health' },
    { name: 'Auth' },
    { name: 'Categories' },
    { name: 'Brands' },
    { name: 'Products' },
    { name: 'Orders' },
    { name: 'Reviews' },
    { name: 'Contacts' },
    { name: 'Users' },
    { name: 'Batches', description: 'Lô hàng – hạn sử dụng (FEFO)' },
    { name: 'Babies', description: 'Hồ sơ bé – tư vấn, cảnh báo, nhắc mua lại' },
    { name: 'Statistics' },
    { name: 'Upload' },
    { name: 'POS', description: 'Bán tại quầy (nhân viên, admin)' }
  ],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT'
      }
    },
    schemas: {
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          full_name: { type: 'string' },
          email: { type: 'string' },
          phone: { type: 'string' },
          role: { type: 'string', enum: ['user', 'admin'] },
          status: { type: 'integer' },
          address: { type: 'string', nullable: true }
        }
      },
      Product: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          category_id: { type: 'integer', nullable: true },
          brand_id: { type: 'integer', nullable: true },
          name: { type: 'string' },
          slug: { type: 'string' },
          image: { type: 'string' },
          price: { type: 'number' },
          sale_price: { type: 'number', nullable: true },
          stock: { type: 'integer', description: 'Tổng các lô còn bán được (chỉ đọc)' },
          usage_days: { type: 'integer', description: 'Thời gian dùng hết sản phẩm (ngày)' },
          status: { type: 'integer' },
          is_featured: { type: 'integer' }
        }
      },
      OrderItemInput: {
        type: 'object',
        required: ['product_id', 'quantity'],
        properties: {
          product_id: { type: 'integer' },
          quantity: { type: 'integer', minimum: 1 }
        }
      },
      Error: envelope({ type: 'object', nullable: true })
    }
  },
  paths: {
    '/': {
      get: {
        tags: ['Health'],
        summary: 'Health check',
        responses: { 200: { description: 'API đang chạy' } }
      }
    },
    '/api/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng ký',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['full_name', 'email', 'password'],
                properties: {
                  full_name: { type: 'string' },
                  email: { type: 'string', format: 'email' },
                  phone: { type: 'string' },
                  password: { type: 'string', minLength: 6 }
                }
              }
            }
          }
        },
        responses: {
          200: { description: 'Tạo tài khoản' },
          409: { description: 'Email đã tồn tại' },
          422: { description: 'Dữ liệu không hợp lệ' }
        }
      }
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng nhập (copy token vào Authorize)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', example: 'admin@gmail.com' },
                  password: { type: 'string', example: '123456' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ token, user }' }, 401: { description: 'Sai thông tin' } }
      }
    },
    '/api/auth/profile': {
      get: {
        tags: ['Auth'],
        summary: 'Hồ sơ hiện tại',
        security: bearer,
        responses: { 200: { description: 'User' }, 401: { description: 'Chưa đăng nhập' } }
      },
      put: {
        tags: ['Auth'],
        summary: 'Cập nhật hồ sơ',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  full_name: { type: 'string' },
                  phone: { type: 'string' },
                  address: { type: 'string' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'User đã cập nhật' } }
      }
    },
    '/api/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Đăng xuất (client xóa token)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/categories': {
      get: { tags: ['Categories'], summary: 'Danh sách danh mục', responses: { 200: { description: 'OK' } } },
      post: {
        tags: ['Categories'],
        summary: 'Tạo danh mục',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  slug: { type: 'string' },
                  description: { type: 'string' },
                  image: { type: 'string' },
                  status: { type: 'integer' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id }' }, 403: { description: 'Không phải admin' } }
      }
    },
    '/api/categories/{id}': {
      get: {
        tags: ['Categories'],
        summary: 'Chi tiết danh mục',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' }, 404: { description: 'Không tìm thấy' } }
      },
      put: {
        tags: ['Categories'],
        summary: 'Cập nhật danh mục',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  slug: { type: 'string' },
                  description: { type: 'string' },
                  image: { type: 'string' },
                  status: { type: 'integer' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      },
      delete: {
        tags: ['Categories'],
        summary: 'Xóa danh mục',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/brands': {
      get: { tags: ['Brands'], summary: 'Danh sách thương hiệu', responses: { 200: { description: 'OK' } } },
      post: {
        tags: ['Brands'],
        summary: 'Tạo thương hiệu',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name'],
                properties: {
                  name: { type: 'string' },
                  slug: { type: 'string' },
                  description: { type: 'string' },
                  logo: { type: 'string' },
                  status: { type: 'integer' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id }' } }
      }
    },
    '/api/brands/{id}': {
      get: {
        tags: ['Brands'],
        summary: 'Chi tiết thương hiệu',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      },
      put: {
        tags: ['Brands'],
        summary: 'Cập nhật thương hiệu',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      },
      delete: {
        tags: ['Brands'],
        summary: 'Xóa thương hiệu',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/products': {
      get: {
        tags: ['Products'],
        summary: 'Danh sách sản phẩm (cửa hàng)',
        parameters: [
          { name: 'q', in: 'query', schema: { type: 'string' } },
          { name: 'age_months', in: 'query', schema: { type: 'integer' }, description: 'Tháng tuổi của bé: bỏ sản phẩm trẻ em sai giai đoạn (trợ lý AI dùng)' },
          { name: 'category', in: 'query', schema: { type: 'integer' } },
          { name: 'brand', in: 'query', schema: { type: 'integer' } },
          { name: 'minPrice', in: 'query', schema: { type: 'number' } },
          { name: 'maxPrice', in: 'query', schema: { type: 'number' } },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['latest', 'price_asc', 'price_desc'] } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 12 } }
        ],
        responses: { 200: { description: '{ items, total, page, limit }' } }
      },
      post: {
        tags: ['Products'],
        summary: 'Tạo sản phẩm',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['name', 'price'],
                properties: {
                  category_id: { type: 'integer' },
                  brand_id: { type: 'integer' },
                  name: { type: 'string' },
                  slug: { type: 'string' },
                  image: { type: 'string' },
                  price: { type: 'number' },
                  sale_price: { type: 'number', nullable: true },
                  usage_days: { type: 'integer', description: 'Thời gian dùng hết sản phẩm (ngày), mặc định 30' },
                  age_range: { type: 'string' },
                  origin: { type: 'string' },
                  weight: { type: 'string' },
                  ingredients: { type: 'string' },
                  benefits: { type: 'string' },
                  usage_instructions: { type: 'string' },
                  short_description: { type: 'string' },
                  description: { type: 'string' },
                  status: { type: 'integer' },
                  is_featured: { type: 'integer' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id }' } }
      }
    },
    '/api/products/featured': {
      get: { tags: ['Products'], summary: 'Sản phẩm nổi bật', responses: { 200: { description: 'OK' } } }
    },
    '/api/products/latest': {
      get: { tags: ['Products'], summary: 'Sản phẩm mới', responses: { 200: { description: 'OK' } } }
    },
    '/api/products/best-selling': {
      get: { tags: ['Products'], summary: 'Sản phẩm bán chạy', responses: { 200: { description: 'OK' } } }
    },
    '/api/products/admin/all': {
      get: {
        tags: ['Products'],
        summary: 'Tất cả sản phẩm (admin, gồm ẩn)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/products/lines': {
      post: {
        tags: ['Products'],
        summary: 'Thêm sản phẩm nhiều size (admin): thông tin chung + mảng sizes [{ label, price, … }]',
        security: bearer,
        responses: { 200: { description: '{ ids }' }, 409: { description: 'Trùng tên sản phẩm' }, 422: { description: 'Size không hợp lệ' } }
      }
    },
    '/api/products/lines/{id}': {
      put: {
        tags: ['Products'],
        summary: 'Sửa sản phẩm nhiều size (admin): thông tin chung áp cho mọi size, thêm hoặc bỏ size',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: '{ ids }' }, 409: { description: 'Trùng tên, hoặc size bỏ đi đã có đơn hàng/lô hàng' } }
      },
      delete: {
        tags: ['Products'],
        summary: 'Xóa sản phẩm cùng mọi size (admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/products/slug/{slug}': {
      get: {
        tags: ['Products'],
        summary: 'Chi tiết theo slug + related',
        parameters: [{ name: 'slug', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { 200: { description: '{ product, related }' } }
      }
    },
    '/api/products/{id}': {
      get: {
        tags: ['Products'],
        summary: 'Chi tiết theo id',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' }, 404: { description: 'Không tìm thấy' } }
      },
      put: {
        tags: ['Products'],
        summary: 'Cập nhật sản phẩm',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      },
      delete: {
        tags: ['Products'],
        summary: 'Xóa sản phẩm',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/orders': {
      get: {
        tags: ['Orders'],
        summary: 'Danh sách đơn (admin)',
        security: bearer,
        parameters: [
          { name: 'status', in: 'query', schema: { type: 'string' } },
          { name: 'q', in: 'query', schema: { type: 'string' }, description: 'id / tên / SĐT / mã đơn' }
        ],
        responses: { 200: { description: 'OK' } }
      },
      post: {
        tags: ['Orders'],
        summary: 'Đặt hàng',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['customer_name', 'phone', 'address', 'items'],
                properties: {
                  customer_name: { type: 'string' },
                  phone: { type: 'string' },
                  address: { type: 'string' },
                  note: { type: 'string' },
                  payment_method: { type: 'string', enum: ['COD', 'ONLINE'] },
                  items: { type: 'array', items: { $ref: '#/components/schemas/OrderItemInput' } }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id, order_number, total_amount }' }, 422: { description: 'Giỏ trống' } }
      }
    },
    '/api/orders/my-orders': {
      get: {
        tags: ['Orders'],
        summary: 'Đơn của tôi',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/orders/{id}': {
      get: {
        tags: ['Orders'],
        summary: 'Chi tiết đơn (user chỉ xem đơn mình)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' }, 404: { description: 'Không tìm thấy' } }
      }
    },
    '/api/orders/{id}/status': {
      put: {
        tags: ['Orders'],
        summary: 'Cập nhật trạng thái đơn / thanh toán',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  order_status: {
                    type: 'string',
                    enum: ['PENDING', 'CONFIRMED', 'SHIPPING', 'COMPLETED', 'CANCELLED']
                  },
                  payment_status: { type: 'string', enum: ['UNPAID', 'PAID'] },
                  cancel_reason: { type: 'string', enum: ['STORE', 'DELIVERY_FAILED', 'RETURNED'], description: 'Khi chuyển sang CANCELLED; giao thất bại / hoàn hàng chỉ từ CONFIRMED, SHIPPING' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/orders/{id}/cancel': {
      put: {
        tags: ['Orders'],
        summary: 'Hủy đơn, trả hàng về đúng lô (khách: đơn chờ xác nhận; quản trị: đơn chưa hoàn thành, kèm lý do)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { cancel_reason: { type: 'string', enum: ['STORE', 'DELIVERY_FAILED', 'RETURNED'] } } } } } },
        responses: { 200: { description: 'OK' }, 400: { description: 'Không hủy được' } }
      }
    },
    '/api/reviews/admin/all': {
      get: {
        tags: ['Reviews'],
        summary: 'Tất cả đánh giá (admin)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/reviews/product/{productId}': {
      get: {
        tags: ['Reviews'],
        summary: 'Đánh giá đã duyệt theo sản phẩm',
        parameters: [{ name: 'productId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/reviews/mine': {
      get: {
        tags: ['Reviews'],
        summary: 'Đánh giá của khách đang đăng nhập (kể cả đang ẩn)',
        security: bearer,
        responses: { 200: { description: 'Danh sách { id, product_id, rating, comment, status, created_at }' } }
      }
    },
    '/api/reviews': {
      post: {
        tags: ['Reviews'],
        summary: 'Gửi đánh giá (đã mua đơn COMPLETED)',
        security: bearer,
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['product_id', 'rating'],
                properties: {
                  product_id: { type: 'integer' },
                  rating: { type: 'integer', minimum: 1, maximum: 5 },
                  comment: { type: 'string' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id }' }, 403: { description: 'Chưa mua / chưa hoàn thành' } }
      }
    },
    '/api/reviews/{id}/status': {
      put: {
        tags: ['Reviews'],
        summary: 'Duyệt / ẩn đánh giá',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', properties: { status: { type: 'integer' } } }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/reviews/{id}': {
      delete: {
        tags: ['Reviews'],
        summary: 'Xóa đánh giá',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/contacts': {
      post: {
        tags: ['Contacts'],
        summary: 'Gửi form tư vấn',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['full_name', 'phone', 'message'],
                properties: {
                  full_name: { type: 'string' },
                  email: { type: 'string' },
                  phone: { type: 'string' },
                  message: { type: 'string' }
                }
              }
            }
          }
        },
        responses: { 200: { description: '{ id }' }, 422: { description: 'Thiếu dữ liệu' } }
      },
      get: {
        tags: ['Contacts'],
        summary: 'Danh sách liên hệ (admin)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/contacts/{id}/status': {
      put: {
        tags: ['Contacts'],
        summary: 'Cập nhật trạng thái liên hệ',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: { status: { type: 'string', enum: ['new', 'read', 'replied'] } }
              }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/contacts/{id}/reply': {
      put: {
        tags: ['Contacts'],
        summary: 'Lưu phản hồi tư vấn',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['reply_message'],
                properties: { reply_message: { type: 'string' } }
              }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/users': {
      get: {
        tags: ['Users'],
        summary: 'Danh sách tài khoản khách hàng hoặc nhân viên (admin)',
        security: bearer,
        parameters: [{ name: 'role', in: 'query', schema: { type: 'string', enum: ['user', 'staff'] } }],
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/products/{id}/units': {
      get: { tags: ['Products'], summary: 'Đơn vị bán và mã vạch của sản phẩm (nhân viên)', security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: '[{ id, name, factor, barcode, price }]' } } },
      put: { tags: ['Products'], summary: 'Thay toàn bộ đơn vị và mã vạch (admin)', security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { units: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, factor: { type: 'integer', minimum: 1 }, barcode: { type: 'string', nullable: true }, price: { type: 'number' } } } } } } } } },
        responses: { 200: { description: 'OK' }, 409: { description: 'Mã vạch đã dùng cho sản phẩm khác' }, 422: { description: 'Dữ liệu không hợp lệ' } } }
    },
    '/api/users/staff': {
      post: { tags: ['Users'], summary: 'Tạo tài khoản nhân viên quầy (admin)', security: bearer,
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { full_name: { type: 'string' }, email: { type: 'string' }, phone: { type: 'string' }, password: { type: 'string', minLength: 6 } } } } } },
        responses: { 200: { description: '{ id }' }, 409: { description: 'Email đã tồn tại' }, 422: { description: 'Dữ liệu không hợp lệ' } } }
    },
    '/api/pos/stream': {
      get: { tags: ['POS'], summary: 'Kênh đẩy (SSE) của máy quầy: báo đang liên lạc, đưa đơn web mới xuống quầy', security: [{ bearerAuth: [] }], responses: { 200: { description: 'text/event-stream' } } }
    },
    '/api/orders/store-status': {
      get: { tags: ['Orders'], summary: 'Quầy có đang mất liên lạc không, và ngưỡng hàng còn ít', responses: { 200: { description: '{ cautious, threshold }' } } }
    },
    '/api/pos/catalog': {
      get: { tags: ['POS'], summary: 'Danh mục cho quầy: đơn vị, mã vạch, lô còn hạn, giảm giá', security: bearer, responses: { 200: { description: '{ generated_at, products }' } } }
    },
    '/api/pos/zalopay': {
      post: { tags: ['POS'], summary: 'Tạo giao dịch ZaloPay cho đơn đang bán tại quầy', security: bearer, requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { amount: { type: 'integer' }, receipt_code: { type: 'string' } } } } } }, responses: { 200: { description: '{ txn_ref, pay_url, amount }' }, 400: { description: 'Chưa có khóa ZaloPay' } } }
    },
    '/api/pos/zalopay/{txn}': {
      get: { tags: ['POS'], summary: 'Hỏi trạng thái giao dịch ZaloPay tại quầy', security: bearer, parameters: [{ name: 'txn', in: 'path', required: true, schema: { type: 'string' } }], responses: { 200: { description: '{ status, amount }' } } }
    },
    '/api/pos/sales': {
      get: { tags: ['POS'], summary: 'Đơn tại quầy theo ngày, tìm theo mã hoặc SĐT (q)', security: bearer,
        parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }, { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'needs_review', in: 'query', schema: { type: 'integer', enum: [1] } }],
        responses: { 200: { description: 'Danh sách đơn kèm dòng hàng và lệch kho' } } },
      post: { tags: ['POS'], summary: 'Tạo đơn tại quầy (gửi lại cùng client_uuid không tạo thêm)', security: bearer,
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { client_uuid: { type: 'string', format: 'uuid' }, receipt_code: { type: 'string' }, sold_at: { type: 'string', format: 'date-time' }, payment_method: { type: 'string', enum: ['CASH', 'QR_TRANSFER'] }, discount_amount: { type: 'number' }, customer_id: { type: 'integer', nullable: true }, seller_id: { type: 'integer', description: 'Người bán, khi đơn được người khác gửi bù' }, zalopay_txn: { type: 'string', description: 'Giao dịch ZaloPay đã đưa khách, được ghi lại khi cổng xác nhận đủ tiền' }, items: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' }, unit_id: { type: 'integer', nullable: true }, unit_name: { type: 'string' }, unit_factor: { type: 'integer' }, quantity: { type: 'integer' }, unit_price: { type: 'number' }, clearance_discount: { type: 'number', description: 'Tiền trừ trên dòng cho phần lấy từ lô cận date' } } } } } } } } },
        responses: { 200: { description: '{ id, receipt_code, total_amount, duplicate, needs_review, shortages }' }, 422: { description: 'Đơn không hợp lệ' } } }
    },
    '/api/pos/overview': {
      get: { tags: ['POS'], summary: 'Tổng quan hôm nay: doanh thu, 7 ngày, việc cần làm', security: bearer, responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/summary': {
      get: { tags: ['POS'], summary: 'Tổng kết một ngày: bán, trả, thu chi, chốt quỹ', security: bearer, parameters: [{ name: 'date', in: 'query', schema: { type: 'string', format: 'date' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/closings': {
      post: { tags: ['POS'], summary: 'Chốt quỹ hôm nay', security: bearer, requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { opening_cash: { type: 'number' }, counted_cash: { type: 'number' }, note: { type: 'string' } } } } } }, responses: { 200: { description: '{ expected_cash, difference }' } } }
    },
    '/api/pos/sales/{id}': {
      get: { tags: ['POS'], summary: 'Chi tiết một đơn quầy kèm số đã trả', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/sales/{id}/returns': {
      post: { tags: ['POS'], summary: 'Khách trả hàng (gửi lại cùng client_uuid không hoàn thêm)', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { client_uuid: { type: 'string', format: 'uuid' }, refund_method: { type: 'string', enum: ['CASH', 'QR_TRANSFER'] }, reason: { type: 'string' }, items: { type: 'array', items: { type: 'object', properties: { order_detail_id: { type: 'integer' }, quantity: { type: 'integer' }, restock: { type: 'boolean' } } } } } } } } }, responses: { 200: { description: '{ id, refund_amount, duplicate }' } } }
    },
    '/api/pos/customers': {
      get: { tags: ['POS'], summary: 'Tìm khách theo tên hoặc số điện thoại', security: bearer, parameters: [{ name: 'q', in: 'query', schema: { type: 'string' } }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['POS'], summary: 'Thêm khách', security: bearer, requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, phone: { type: 'string' }, note: { type: 'string' } } } } } }, responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/customers/{id}': {
      get: { tags: ['POS'], summary: 'Khách và lịch sử mua', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/cash': {
      get: { tags: ['POS'], summary: 'Sổ thu chi theo ngày', security: bearer, parameters: [{ name: 'date', in: 'query', schema: { type: 'string', format: 'date' } }], responses: { 200: { description: 'OK' } } },
      post: { tags: ['POS'], summary: 'Lập phiếu thu hoặc chi', security: bearer, requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { type: { type: 'string', enum: ['IN', 'OUT'] }, method: { type: 'string', enum: ['CASH', 'QR_TRANSFER'] }, amount: { type: 'number' }, category: { type: 'string' }, note: { type: 'string' } } } } } }, responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/cash/{id}/void': {
      post: { tags: ['POS'], summary: 'Hủy phiếu thu chi (admin)', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/sales/{id}/void': {
      post: { tags: ['POS'], summary: 'Hủy đơn quầy trong ngày, trả hàng về lô (admin)', security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/pos/stock-issues/{id}/resolve': {
      post: { tags: ['POS'], summary: 'Ghi nhận đã xử lý lệch kho (admin)', security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { note: { type: 'string' } } } } } }, responses: { 200: { description: 'OK' } } }
    },
    '/api/users/{id}/status': {
      put: {
        tags: ['Users'],
        summary: 'Khóa / mở tài khoản khách hàng hoặc nhân viên',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: { type: 'object', properties: { status: { type: 'integer', enum: [0, 1] } } }
            }
          }
        },
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/statistics/dashboard': {
      get: {
        tags: ['Statistics'],
        summary: 'Tổng quan admin',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/statistics/revenue-by-month': {
      get: {
        tags: ['Statistics'],
        summary: 'Doanh thu 12 tháng (đơn COMPLETED)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/statistics/best-selling-products': {
      get: {
        tags: ['Statistics'],
        summary: 'Top bán chạy (admin)',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/statistics/low-stock-products': {
      get: {
        tags: ['Statistics'],
        summary: 'Sản phẩm tồn ≤ 10',
        security: bearer,
        responses: { 200: { description: 'OK' } }
      }
    },
    '/api/orders/preview': {
      post: {
        tags: ['Orders'],
        summary: 'Xem trước giá giỏ hàng theo FEFO (tách dòng giá cận date)',
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' }, quantity: { type: 'integer' } } } } } } } }
        },
        responses: { 200: { description: '{ lines, problems, total }' } }
      }
    },
    '/api/batches': {
      get: {
        tags: ['Batches'],
        summary: 'Danh sách lô kèm trạng thái HSD và % giảm gợi ý (admin)',
        security: bearer,
        parameters: [
          { name: 'product_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string', enum: ['NORMAL', 'NEAR_EXPIRY', 'BLOCKED', 'EXPIRED'] } },
          { name: 'in_stock', in: 'query', schema: { type: 'string', enum: ['1'] } }
        ],
        responses: { 200: { description: 'OK' } }
      },
      post: {
        tags: ['Batches'],
        summary: 'Nhập lô hàng (admin)',
        security: bearer,
        requestBody: { required: true, content: { 'application/json': { schema: {
                type: 'object',
                required: ['lot_number', 'manufactured_date', 'expiry_date', 'quantity'],
                properties: {
                  product_id: { type: 'integer' },
                  lot_number: { type: 'string' },
                  manufactured_date: { type: 'string', format: 'date' },
                  expiry_date: { type: 'string', format: 'date' },
                  quantity: { type: 'integer', minimum: 1 }
                }
              } } } },
        responses: { 200: { description: 'OK' }, 409: { description: 'Trùng số lô' }, 422: { description: 'Dữ liệu không hợp lệ' } }
      }
    },
    '/api/batches/{id}': {
      put: {
        tags: ['Batches'],
        summary: 'Sửa lô chưa bán đơn nào (admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { required: true, content: { 'application/json': { schema: {
                type: 'object',
                required: ['lot_number', 'manufactured_date', 'expiry_date', 'quantity'],
                properties: {
                  product_id: { type: 'integer' },
                  lot_number: { type: 'string' },
                  manufactured_date: { type: 'string', format: 'date' },
                  expiry_date: { type: 'string', format: 'date' },
                  quantity: { type: 'integer', minimum: 1 }
                }
              } } } },
        responses: { 200: { description: 'OK' }, 400: { description: 'Lô đã có trong đơn' } }
      }
    },
    '/api/batches/{id}/discount': {
      put: {
        tags: ['Batches'],
        summary: 'Duyệt % giảm xả hàng cho lô cận date (0 = bỏ giảm) (admin)',
        security: bearer,
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { discount_percent: { type: 'integer', minimum: 0, maximum: 90 } } } } } },
        responses: { 200: { description: 'OK' }, 400: { description: 'Lô không ở trạng thái cận date' } }
      }
    },
    '/api/statistics/expiry-alerts': {
      get: {
        tags: ['Statistics'],
        summary: 'Cảnh báo HSD: lô cận date chưa giảm giá, lô ngừng bán / hết hạn còn hàng',
        security: bearer,
        responses: { 200: { description: '{ near_expiry_total, need_discount, blocked }' } }
      }
    },
    '/api/babies': {
      get: { tags: ['Babies'], summary: 'Hồ sơ bé của tôi (tháng tuổi, size bỉm, giai đoạn sữa)', security: bearer, responses: { 200: { description: 'OK' } } },
      post: { tags: ['Babies'], summary: 'Tạo hồ sơ bé', security: bearer, requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'birth_date'], properties: { name: { type: 'string' }, birth_date: { type: 'string', format: 'date' }, weight_kg: { type: 'number' }, conditions: { type: 'array', items: { type: 'string', enum: ['CMPA', 'LACTOSE', 'CONSTIPATION', 'UNDERWEIGHT', 'PREMATURE'] } } } } } } }, responses: { 200: { description: 'OK' }, 422: { description: 'Dữ liệu không hợp lệ' } } }
    },
    '/api/babies/{id}': {
      put: { tags: ['Babies'], summary: 'Sửa hồ sơ bé', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name', 'birth_date'], properties: { name: { type: 'string' }, birth_date: { type: 'string', format: 'date' }, weight_kg: { type: 'number' }, conditions: { type: 'array', items: { type: 'string', enum: ['CMPA', 'LACTOSE', 'CONSTIPATION', 'UNDERWEIGHT', 'PREMATURE'] } } } } } } }, responses: { 200: { description: 'OK' } } },
      delete: { tags: ['Babies'], summary: 'Xóa hồ sơ bé', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/babies/{id}/default': {
      put: { tags: ['Babies'], summary: 'Chọn bé dùng để tư vấn', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: 'OK' } } }
    },
    '/api/babies/{id}/recommendations': {
      get: { tags: ['Babies'], summary: 'Gợi ý sản phẩm theo giai đoạn tuổi và cơ địa của bé', security: bearer, parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }], responses: { 200: { description: '{ baby, items, note }' } } }
    },
    '/api/babies/check-cart': {
      post: { tags: ['Babies'], summary: 'Cảnh báo an toàn cho sản phẩm trong giỏ theo hồ sơ bé', security: bearer,
        requestBody: { content: { 'application/json': { schema: { type: 'object', properties: { baby_id: { type: 'integer' }, items: { type: 'array', items: { type: 'object', properties: { product_id: { type: 'integer' } } } } } } } } },
        responses: { 200: { description: '{ baby, warnings }' } } }
    },
    '/api/babies/replenishment': {
      get: { tags: ['Babies'], summary: 'Sản phẩm sắp hết theo đơn đã hoàn thành (nhắc mua lại)', security: bearer, responses: { 200: { description: 'OK' } } }
    },
    '/api/upload': {
      post: {
        tags: ['Upload'],
        summary: 'Upload ảnh (admin, field `image`)',
        security: bearer,
        requestBody: {
          required: true,
          content: {
            'multipart/form-data': {
              schema: {
                type: 'object',
                properties: { image: { type: 'string', format: 'binary' } }
              }
            }
          }
        },
        responses: { 200: { description: '{ url }' } }
      }
    }
  }
};

export default spec;
