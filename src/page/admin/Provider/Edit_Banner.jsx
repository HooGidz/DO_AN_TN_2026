@extends('admin.layout')
@section('admin_content')
    <div class="p-2">
        <h1>Sửa thông tin nhà cung cấp</h1>
    </div>
    <div style="padding: 0px 30px;">
        @foreach ($edit_provider as $key => $edit_value)
            <form action="{{ URL::to('/admin/update-provider/' . $edit_value->Provider_ID) }}" method="post">
                {{ csrf_field() }}
                <div class="pb-3">
                    <label for="defaultFormControlInput" class="form-label">Tên nhà cung cấp</label>
                    <input value="{{$edit_value->ProviderName}}" name="name" type="text" class="form-control"
                        id="defaultFormControlInput" placeholder="Tên danh mục" aria-describedby="defaultFormControlHelp">
                </div>
                <div class="pb-3">
                    <label for="defaultFormControlInput" class="form-label">Địa chỉ</label>
                    <input value="{{$edit_value->Address}}" name="address" type="text" class="form-control"
                        id="defaultFormControlInput" placeholder="Địa chỉ" aria-describedby="defaultFormControlHelp">
                </div>
                <div class="pb-3">
                    <label for="defaultFormControlInput" class="form-label">Số điện thoại</label>
                    <input value="{{$edit_value->Phone}}" name="phone" type="text" class="form-control"
                        id="defaultFormControlInput" placeholder="Số điện thoại" aria-describedby="defaultFormControlHelp">
                </div>
                <div class="pb-3">
                    <label for="defaultFormControlInput" class="form-label">Email</label>
                    <input value="{{$edit_value->Email}}" name="email" type="text" class="form-control"
                        id="defaultFormControlInput" placeholder="Email" aria-describedby="defaultFormControlHelp">
                </div>
                <div class="pb-3">
                    <label for="defaultFormControlInput" class="form-label">Mô tả</label>
                    <textarea name="description" class="form-control" id="exampleFormControlTextarea1" rows="2">{{$edit_value->Description}}</textarea>
                </div>
                <div>
                    <label for="defaultFormControlInput" class="form-label">Trạng thái</label>
                    <select name="status" id="defaultSelect" class="form-select">
                        @if ($edit_value->Status == 1)
                            <option value="1">Hợp tác</option>
                            <option value="0">Ngừng hợp tác</option>
                        @else
                            <option value="0">Ngừng hợp tác</option>
                            <option value="1">Hợp tác</option>
                        @endif
                    </select>
                </div>
                <button type="submit" class="btn btn-primary mt-3">Cập nhật danh mục</button>
            </form>
        @endforeach
        <button onclick='history.back()' class="btn btn-secondary mt-3">Quay lại</button>
    </div>
@endsection