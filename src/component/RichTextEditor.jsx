import ReactQuill from 'react-quill-new';
import 'react-quill-new/dist/quill.snow.css';
import './RichTextEditor.css';

const modules = {
  toolbar: {
    container: [
      [{ header: [1, 2, 3, false] }],
      ['bold', 'italic', 'underline', 'strike'],
      ['link', 'image', 'video'],
      [{ list: 'ordered' }, { list: 'bullet' }],
      [{ indent: '-1' }, { indent: '+1' }],
      ['blockquote', 'code-block'],
      ['clean'],
    ],
    handlers: {
      image() {
        const editor = this.quill;
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'image/*';
        input.onchange = () => {
          const file = input.files?.[0];
          if (!file) return;

          const reader = new FileReader();
          reader.onload = () => {
            const range = editor.getSelection(true);
            editor.insertEmbed(range.index, 'image', reader.result, 'user');
            editor.setSelection(range.index + 1, 'silent');
          };
          reader.readAsDataURL(file);
        };
        input.click();
      },
    },
  },
};

export default function RichTextEditor({ id, value, onChange, placeholder = 'Nhập nội dung bài viết...' }) {
  return (
    <div className="blog-rich-editor">
      <ReactQuill
        id={id}
        theme="snow"
        value={value}
        onChange={onChange}
        modules={modules}
        placeholder={placeholder}
      />
    </div>
  );
}